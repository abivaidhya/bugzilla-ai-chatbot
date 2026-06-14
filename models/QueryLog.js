const mongoose = require("mongoose");

const queryLogSchema = new mongoose.Schema(
  {
    message: { type: String, required: true },
    intent: { type: Object, required: false },
    intentConfidence: { type: Number, required: false },
    bugzillaMeta: { type: Object, required: false },
    createdAt: { type: Date, required: true },
  },
  { minimize: false }
);

const QueryLog = mongoose.models.QueryLog || mongoose.model("QueryLog", queryLogSchema);

module.exports = { QueryLog };

