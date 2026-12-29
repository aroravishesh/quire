const mongoose = require('mongoose');

/** How often something was tried lately. Kept in the database so every server instance counts together. */
const attemptSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  until: { type: Date, required: true, expires: 0 },
});

module.exports = mongoose.model('Attempt', attemptSchema);
