const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/** The content of a document as it was before a later save replaced it. */
const versionSchema = new mongoose.Schema(
  {
    document: { type: ObjectId, ref: 'Document', required: true },
    content: { type: mongoose.Schema.Types.Mixed, required: true },
    text: { type: String, default: '' },
    revision: { type: Number, required: true },
    editedBy: { type: ObjectId, ref: 'User' },
    editedAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false },
);

versionSchema.index({ document: 1, revision: -1 });

module.exports = mongoose.model('Version', versionSchema);
