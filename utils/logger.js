const pino = require("pino");

const { config } = require("../config/config");

const logger = pino({
  level: config.logLevel,
  redact: {
    paths: ["req.headers.authorization", "req.headers.cookie", "*.apiKey", "*.token"],
    remove: true,
  },
});

module.exports = { logger };

