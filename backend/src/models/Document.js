const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const ROLES = ['viewer', 'commenter', 'editor'];

const documentSchema = new mongoose.Schema(
  {
    title: { type: String, default: 'Untitled document', trim: true, maxlength: 200 },
    owner: { type: ObjectId, ref: 'User', required: true, index: true },
    /** Tiptap/ProseMirror JSON, always validated by contentService before it gets here. */
    content: { type: mongoose.Schema.Types.Mixed, required: true },
    /** Plain text of the content, for search and previews. */
    text: { type: String, default: '' },
    /** Goes up by one on every content save. A save must name the revision it started from. */
    revision: { type: Number, default: 1 },
    shares: [{ _id: false, user: { type: ObjectId, ref: 'User', required: true }, role: { type: String, enum: ROLES, required: true } }],
    starredBy: [{ type: ObjectId, ref: 'User' }],
    importedFrom: { type: String, default: null },
    lastEditedBy: { type: ObjectId, ref: 'User' },
    contentUpdatedAt: { type: Date, default: Date.now },
    lastSnapshotAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, minimize: false },
);

documentSchema.index({ 'shares.user': 1 });

module.exports = mongoose.model('Document', documentSchema);
module.exports.ROLES = ROLES;
