const crypto = require("crypto");
const { z } = require("zod");

const { orchestratorService } = require("../services/orchestratorService");
const { logger } = require("../utils/logger");

const bodySchema = z.object({
  message: z.string().trim().min(1).max(4000),
});

const chatController = {
  async postChat(req, res) {
    try {
      const parsed = bodySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid request body" });
      }

      const { message } = parsed.data;
      const requestId = crypto.randomUUID();
      const log = req.log || logger;

      const result = await orchestratorService.handleChat({
        message,
        requestId,
        log,
      });

      res.json(result);
    } catch (err) {
      const log = req.log || logger;
      log.error(
        { err: { name: err?.name, message: err?.message, stack: err?.stack } },
        "Chat controller failed"
      );
      res.status(500).json({ error: "Internal server error" });
    }
  },
};

module.exports = { chatController };

