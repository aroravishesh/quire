const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/** Who has a document open. Each open tab checks in every few seconds; MongoDB clears old entries. */
const presenceSchema = new mongoose.Schema({
  document: { type: ObjectId, required: true },
  user: { type: ObjectId, ref: 'User', required: true },
  seenAt: { type: Date, required: true, expires: 60 },
});

presenceSchema.index({ document: 1, user: 1 }, { unique: true });

module.exports = mongoose.model('Presence', presenceSchema);
