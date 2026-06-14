const express = require("express");

const { chatController } = require("../controllers/chatController");

const router = express.Router();

// Mounted at /api/chat → POST /api/chat
router.post("/", chatController.postChat);

module.exports = { router };

