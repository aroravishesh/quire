const mongoose = require('mongoose');

/** Wrong passwords for one email. Kept in the database so every server instance counts together. */
const loginFailureSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  until: { type: Date, required: true, expires: 0 },
});

module.exports = mongoose.model('LoginFailure', loginFailureSchema);
