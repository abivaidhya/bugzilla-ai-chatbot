const { llmService } = require("./llmService");
const { bugzillaService } = require("./bugzillaService");
const {
  formatSearchResults,
  formatBugDetails,
  formatCreateResult,
  formatUpdateResult,
  formatUnknown,
} = require("./responseFormatter");

function nowMs() {
  return Date.now();
}

function safeUnknownResult({ intent, confidence }) {
  return {
    summary: formatUnknown(),
    data: null,
    intent: intent || { action: "unknown", filters: {}, bug_id: null, payload: {} },
    confidence: typeof confidence === "number" ? confidence : 0.2,
  };
}

function safeFailureResult() {
  return {
    summary: "Something went wrong while contacting Bugzilla. Please try again.",
    data: null,
    intent: { action: "unknown", filters: {}, bug_id: null, payload: {} },
    confidence: 0.2,
  };
}

const orchestratorService = {
  async handleChat({ message, requestId, log }) {
    return orchestratorService.handleUserMessage({ message, requestId, log });
  },

  async handleUserMessage({ message, requestId, log }) {
    const startedAt = nowMs();
    log.info({ requestId, messageLength: message?.length || 0 }, "Orchestrator received message");

    try {
      const { intent, confidence, rawModelText } = await llmService.parseIntent({
        message,
        requestId,
        log,
      });

      log.info({ requestId, intent, confidence }, "Parsed intent");
      if (rawModelText) {
        log.info(
          { requestId, llmOutputPreview: String(rawModelText).slice(0, 400) },
          "LLM raw output (truncated)"
        );
      }

      if (!intent || intent.action === "unknown") {
        log.warn({ requestId, intent, confidence }, "Unknown intent");
        return safeUnknownResult({ intent, confidence });
      }

      log.info({ requestId, action: intent.action }, "Routing intent action");

      let bugzillaData = null;
      let summary = "Done.";

      switch (intent.action) {
        case "search_bugs":
          console.log(
            "INTENT FILTERS:",
            JSON.stringify(intent.filters, null, 2)
          );
        
          bugzillaData = await bugzillaService.searchBugs(
            intent.filters,
            { requestId, log }
          );
        
          console.log(
            "BUGZILLA RETURN COUNT:",
            Array.isArray(bugzillaData)
              ? bugzillaData.length
              : "NOT ARRAY"
          );
        
          summary = formatSearchResults(bugzillaData);
          break;
        case "get_bug":
          bugzillaData = await bugzillaService.getBug(intent.bug_id, { requestId, log });
          summary = formatBugDetails(bugzillaData);
          break;
        case "create_bug":
          bugzillaData = await bugzillaService.createBug(intent.payload, { requestId, log });
          summary = formatCreateResult(bugzillaData);
          break;
        case "update_bug":
          bugzillaData = await bugzillaService.updateBug(intent.bug_id, intent.payload, {
            requestId,
            log,
          });
          summary = formatUpdateResult(bugzillaData, intent.bug_id);
          break;
        default:
          log.warn({ requestId, intent }, "Unsupported action; returning unknown");
          return safeUnknownResult({ intent: { action: "unknown", filters: {}, bug_id: null, payload: {} } });
      }

      const durationMs = nowMs() - startedAt;
      log.info(
        { requestId, action: intent.action, durationMs, confidence },
        "Orchestrator completed"
      );

      return {
        summary,
        data: bugzillaData,
        intent,
        confidence,
      };
    } catch (err) {
      const durationMs = nowMs() - startedAt;
    
      console.error("\n========== ORCHESTRATOR ERROR ==========");
      console.error("MESSAGE:", err?.message);
      console.error("STACK:", err?.stack);
    
      if (err?.response) {
        console.error(
          "BUGZILLA STATUS:",
          err.response.status
        );
    
        console.error(
          "BUGZILLA DATA:",
          JSON.stringify(err.response.data, null, 2)
        );
      }
    
      console.error("========================================\n");
    
      log.error(
        {
          requestId,
          durationMs,
          err: {
            name: err?.name,
            message: err?.message,
            stack: err?.stack,
          },
        },
        "Orchestrator failed"
      );
    
      return safeFailureResult();
    }
  },
};

module.exports = { orchestratorService };

