const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/** A comment, or a reply when `parent` is set. Only the first comment of a thread is resolved. */
const commentSchema = new mongoose.Schema(
  {
    document: { type: ObjectId, ref: 'Document', required: true, index: true },
    parent: { type: ObjectId, ref: 'Comment', default: null },
    author: { type: ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, maxlength: 2000 },
    /** The words it is about. Empty when it is about the whole document. */
    quote: { type: String, default: '', maxlength: 200 },
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Comment', commentSchema);
