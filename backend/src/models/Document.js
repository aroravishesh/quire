const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const ROLES = ['viewer', 'commenter', 'editor'];

const STATUSES = ['draft', 'review', 'approved'];

const documentSchema = new mongoose.Schema(
  {
    title: { type: String, default: 'Untitled document', trim: true, maxlength: 200 },
    owner: { type: ObjectId, ref: 'User', required: true },
    /** Tiptap/ProseMirror JSON, always validated by contentService before it gets here. */
    content: { type: mongoose.Schema.Types.Mixed, required: true },
    /** Plain text of the content, for search. */
    text: { type: String, default: '' },
    /** The start of the text, so lists never load whole documents. */
    preview: { type: String, default: '' },
    /** How many operations led to this content. A change must name the revision it started from. */
    revision: { type: Number, default: 1 },
    /**
     * The latest operations, so an editor that is a little behind can catch up without reloading.
     * Kept in the document itself: the content and its operations change together or not at all.
     */
    recent: {
      type: [{ _id: false, from: Number, to: Number, clientId: String, steps: [mongoose.Schema.Types.Mixed] }],
      select: false,
    },
    shares: [{ _id: false, user: { type: ObjectId, ref: 'User', required: true }, role: { type: String, enum: ROLES, required: true }, expiresAt: { type: Date, default: null } }],
    /** Nobody can change an approved document until its owner reopens it. */
    status: { type: String, enum: STATUSES, default: 'draft' },
    starredBy: [{ type: ObjectId, ref: 'User' }],
    importedFrom: { type: String, default: null },
    lastEditedBy: { type: ObjectId, ref: 'User' },
    contentUpdatedAt: { type: Date, default: Date.now },
    lastSnapshotAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, minimize: false },
);

// The two questions every list asks: what do I own, and what is shared with me, newest first.
documentSchema.index({ owner: 1, deletedAt: 1, contentUpdatedAt: -1 });
documentSchema.index({ 'shares.user': 1, deletedAt: 1, contentUpdatedAt: -1 });

module.exports = mongoose.model('Document', documentSchema);
module.exports.ROLES = ROLES;
module.exports.STATUSES = STATUSES;
