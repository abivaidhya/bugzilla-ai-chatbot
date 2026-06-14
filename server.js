require("./utils/checkNodeVersion");

const http = require("http");

const { createApp } = require("./utils/createApp");
const { config } = require("./config/config");
const { connectMongoIfConfigured } = require("./utils/mongo");
const { logger } = require("./utils/logger");

async function main() {
  await connectMongoIfConfigured();

  const app = createApp();
  const server = http.createServer(app);

  server.listen(config.port, () => {
    logger.info({ port: config.port, env: config.nodeEnv }, "Server listening");
  });
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exitCode = 1;
});

