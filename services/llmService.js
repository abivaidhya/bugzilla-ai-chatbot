const { GoogleGenerativeAI, FunctionCallingMode, SchemaType } = require("@google/generative-ai");
const { z } = require("zod");

const { config } = require("../config/config");

const IntentSchema = z
  .object({
    action: z.enum(["search_bugs", "get_bug", "create_bug", "update_bug", "unknown"]),
    filters: z.record(z.any()),
    bug_id: z.union([z.number().int().positive(), z.null()]),
    payload: z.record(z.any()),
  })
  .strict();

function extractFirstJsonObject(text) {
  if (!text) return null;
  const start = text.indexOf("{");
  if (start === -1) return null;

  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") depth++;
    if (ch === "}") depth--;
    if (depth === 0) {
      const candidate = text.slice(start, i + 1);
      try {
        return JSON.parse(candidate);
      } catch {
        return null;
      }
    }
  }
  return null;
}

function buildSystemPrompt() {
  return [
    "Role: You are a deterministic intent parser for a Bugzilla chat assistant.",
    "",
    "CRITICAL OUTPUT RULES:",
    "- You MUST call the function named emit_intent exactly once.",
    "- You MUST NOT output any text outside the function call (no prose, no explanations).",
    "- You MUST NOT output markdown.",
    "- You MUST ALWAYS return valid structured function arguments.",
    "- If you are uncertain, choose action='unknown'.",
    "",
    "Guidelines:",
    "- Prefer explicit fields over vague text.",
    "- For date ranges like 'last 7 days', use filters.created_within_days=7.",
    "- For severity words, map to Bugzilla severity strings when possible, otherwise pass through.",
    "- If missing required info for create/update, still return an action with best-effort fields. If too vague, return unknown.",
    "- If you cannot determine the action, use action='unknown'.",
    "",
    "Few-shot examples (input -> function arguments):",
    "Input: Show me high severity bugs from last 7 days",
    'Output: {"action":"search_bugs","filters":{"severity":"high","created_within_days":7},"bug_id":null,"payload":{}}',
    "",
    "Input: Summarize bug 12345",
    'Output: {"action":"get_bug","filters":{},"bug_id":12345,"payload":{}}',
    "",
    "Input: Create a bug for login failure issue",
    'Output: {"action":"create_bug","filters":{},"bug_id":null,"payload":{"summary":"Login failure issue","description":"Login fails for some users. Add steps to reproduce, expected vs actual, and logs if available.","severity":"normal"}}',
    "",
    "Input: Update bug 12345 to resolved",
    'Output: {"action":"update_bug","filters":{},"bug_id":12345,"payload":{"status":"RESOLVED"}}',
    "",
    "Input: What is Bugzilla?",
    'Output: {"action":"unknown","filters":{},"bug_id":null,"payload":{}}',
    "",
    "Edge cases:",
    "Input: Update the bug to resolved",
    'Output: {"action":"unknown","filters":{},"bug_id":null,"payload":{}}',
    "",
    "Input: Create a bug",
    'Output: {"action":"unknown","filters":{},"bug_id":null,"payload":{}}',
    "",
    "Input: Show me bugs",
    'Output: {"action":"search_bugs","filters":{},"bug_id":null,"payload":{}}',
  ].join("\n");
}

function normalizeIntent(maybeIntent) {
  const parsed = IntentSchema.safeParse(maybeIntent);
  if (!parsed.success) return null;

  const intent = parsed.data;

  // Normalize bug_id to integer or null
  if (intent.bug_id !== null) {
    const n = Number(intent.bug_id);
    intent.bug_id = Number.isFinite(n) ? Math.trunc(n) : null;
  }

  // Ensure required objects exist (schema requires, but keep defensive)
  if (!intent.filters || typeof intent.filters !== "object") intent.filters = {};
  if (!intent.payload || typeof intent.payload !== "object") intent.payload = {};

  return intent;
}

function isNonEmptyObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0;
}

function validateIntentSemantics(intent) {
  if (!intent || !intent.action) return false;

  switch (intent.action) {
    case "get_bug":
      return typeof intent.bug_id === "number" && Number.isInteger(intent.bug_id);
    case "update_bug":
      return (
        typeof intent.bug_id === "number" &&
        Number.isInteger(intent.bug_id) &&
        isNonEmptyObject(intent.payload)
      );
    case "search_bugs":
      return Boolean(intent.filters) && typeof intent.filters === "object" && !Array.isArray(intent.filters);
    case "create_bug":
      return isNonEmptyObject(intent.payload);
    case "unknown":
      return true;
    default:
      return false;
  }
}

function deriveConfidence(intent) {
  if (!intent || intent.action === "unknown") return 0.2;
  if (intent.action === "get_bug" && intent.bug_id) return 0.9;
  if (intent.action === "search_bugs") return 0.85;
  if (intent.action === "update_bug") return 0.8;
  if (intent.action === "create_bug") return 0.6;
  return 0.7;
}

function createUnknownIntent() {
  return { action: "unknown", filters: {}, bug_id: null, payload: {} };
}

function buildEmitIntentFunction() {
  return {
    name: "emit_intent",
    description:
      "Emit a single Bugzilla intent object. Always populate action, filters, bug_id, payload.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        action: {
          type: "string",
          enum: ["search_bugs", "get_bug", "create_bug", "update_bug", "unknown"],
        },
        filters: { type: SchemaType.OBJECT },
        bug_id: { type: SchemaType.INTEGER, nullable: true },
        payload: { type: SchemaType.OBJECT },
      },
      required: ["action", "filters", "bug_id", "payload"],
    },
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseFunctionArgs(args) {
  if (!args) return null;
  if (typeof args === "string") {
    try {
      return JSON.parse(args);
    } catch {
      return null;
    }
  }
  if (typeof args === "object") return args;
  return null;
}

function extractRawModelText(response) {
  try {
    return response.text?.() || "";
  } catch {
    const parts = response.candidates?.[0]?.content?.parts ?? [];
    return parts
      .map((part) => {
        if (typeof part.text === "string") return part.text;
        if (part.functionCall) return `[functionCall:${part.functionCall.name}]`;
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
}

function extractFunctionCall(response) {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const functionPart = parts.find((part) => part.functionCall?.name === "emit_intent");
  return functionPart?.functionCall ?? null;
}

async function callGeminiWithRetry({ genAI, requestId, log, system, user }) {
  const maxAttempts = 3; // initial + 2 retries

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      log.info(
        { requestId, model: config.geminiModel, attempt, maxAttempts },
        "Calling Gemini for intent parsing"
      );

      const model = genAI.getGenerativeModel({
        model: config.geminiModel,
        systemInstruction: system,
        tools: [{ functionDeclarations: [buildEmitIntentFunction()] }],
        toolConfig: {
          functionCallingConfig: {
            mode: FunctionCallingMode.ANY,
            allowedFunctionNames: ["emit_intent"],
          },
        },
      });

      const result = await model.generateContent({
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 400,
        },
      });

      const response = result.response;
      const functionCall = extractFunctionCall(response);

      if (!functionCall) {
        log.warn({ requestId, attempt }, "Gemini response missing emit_intent function call");
        if (attempt < maxAttempts) {
          await sleep(200 * attempt);
          continue;
        }
      }

      return {
        response,
        functionCall,
        rawModelText: extractRawModelText(response),
      };
    } catch (err) {
      log.warn(
        { requestId, attempt, err: { name: err?.name, message: err?.message } },
        "Gemini call failed"
      );
      if (attempt < maxAttempts) {
        await sleep(250 * attempt);
        continue;
      }
      throw err;
    }
  }

  // Should be unreachable, but keep deterministic behavior.
  return null;
}

const llmService = {
  async parseIntent({ message, requestId, log }) {
    const genAI = new GoogleGenerativeAI(config.geminiApiKey);

    const system = buildSystemPrompt();
    const user = [
      "Parse the following user message into intent JSON.",
      `User message: ${message}`,
    ].join("\n");

    let resp = null;
    try {
      resp = await callGeminiWithRetry({ genAI, requestId, log, system, user });
    } catch (err) {
      log.warn({ requestId }, "All Gemini retries failed; falling back to unknown intent");
      return {
        intent: createUnknownIntent(),
        confidence: 0.2,
        rawModelText: "",
      };
    }

    const rawModelText = resp?.rawModelText || "";

    log.info(
      {
        requestId,
        rawModelText,
        functionCall: resp?.functionCall,
      },
      "Raw Gemini response"
    );

    console.log(
      "FUNCTION CALL:",
      JSON.stringify(resp?.functionCall, null, 2)
    );

    const fromFunction = parseFunctionArgs(resp?.functionCall?.args);

    log.info(
      { requestId, llmOutputPreview: rawModelText.slice(0, 400) },
      "LLM intent raw output"
    );

    // Execution order:
    // 1) Function output
    // 2) Extract JSON from text (ONLY if function output missing)
    // 3) Final fallback unknown
    let candidate = normalizeIntent(fromFunction);

    // Fallback: try to extract JSON from any text if tool output is missing
    if (!candidate) {
      const json = extractFirstJsonObject(rawModelText);
      candidate = normalizeIntent(json);
    }

    if (!candidate) {
      log.warn({ requestId }, "Intent parsing failed; falling back to unknown");
      const intent = createUnknownIntent();
      const confidence = deriveConfidence(intent);
      return { intent, confidence, rawModelText };
    }

    const semanticallyValid = validateIntentSemantics(candidate);
    if (!semanticallyValid) {
      log.warn({ requestId, intent: candidate }, "Intent semantic validation failed; using unknown");
      const intent = createUnknownIntent();
      const confidence = deriveConfidence(intent);
      return { intent, confidence, rawModelText };
    }

    if (candidate.action === "unknown") {
      log.warn({ requestId, intent: candidate }, "Parsed intent is unknown");
    }

    const confidence = deriveConfidence(candidate);
    log.info({ requestId, intent: candidate, confidence }, "Parsed intent");

    return { intent: candidate, confidence, rawModelText };
  },
};

module.exports = { llmService };
