const dotenv = require("dotenv");
dotenv.config();

function required(name, value) {
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

const config = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 5001),

  geminiApiKey: (process.env.GEMINI_API_KEY || "").trim(),
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",

  bugzillaBaseUrl: process.env.BUGZILLA_BASE_URL || "",
  bugzillaApiKey: process.env.BUGZILLA_API_KEY || "",

  mongodbUri: process.env.MONGODB_URI || "",

  cacheTtlSeconds: Number(process.env.CACHE_TTL_SECONDS || 60),
  logLevel: process.env.LOG_LEVEL || "info",
};

function assertCoreConfig() {
  required("BUGZILLA_BASE_URL", config.bugzillaBaseUrl);
  // BUGZILLA_API_KEY may be optional depending on Bugzilla instance; keep as soft requirement.
  required("GEMINI_API_KEY", config.geminiApiKey);
}

module.exports = { config, assertCoreConfig };

