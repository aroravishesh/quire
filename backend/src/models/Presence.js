const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/** Who has a document open. Each open tab checks in every few seconds; MongoDB clears old entries. */
const presenceSchema = new mongoose.Schema({
  document: { type: ObjectId, required: true },
  user: { type: ObjectId, ref: 'User', required: true },
  /** Where they are in the text. */
  cursor: { type: { _id: false, anchor: Number, head: Number }, default: null },
  seenAt: { type: Date, required: true, expires: 60 },
});

presenceSchema.index({ document: 1, user: 1 }, { unique: true });

module.exports = mongoose.model('Presence', presenceSchema);
