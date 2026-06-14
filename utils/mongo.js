const mongoose = require("mongoose");

const { config } = require("../config/config");
const { logger } = require("./logger");

async function connectMongoIfConfigured() {
  if (!config.mongodbUri) {
    logger.info("MONGODB_URI not set; skipping Mongo connection");
    return;
  }

  mongoose.set("strictQuery", true);
  await mongoose.connect(config.mongodbUri);
  logger.info("Connected to MongoDB");
}

module.exports = { connectMongoIfConfigured };

