const cors = require("cors");
const express = require("express");
const pinoHttp = require("pino-http");

const { logger } = require("./logger");
const { errorHandler, notFoundHandler } = require("./errors");
const { router: chatRoutes } = require("../routes/chatRoutes");

function createApp() {
  const app = express();

  app.use(
    pinoHttp({
      logger,
      quietReqLogger: true,
    })
  );
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (req, res) => res.json({ ok: true }));

  app.use("/api/chat", chatRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };

