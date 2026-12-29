const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const TYPES = [
  'created', 'imported', 'copied', 'renamed', 'edited', 'version_restored', 'shared', 'role_changed',
  'access_removed', 'left', 'owner_changed', 'status_changed', 'commented', 'resolved', 'trashed', 'restored',
];

/** Who did what to a document. Entries are only ever added. */
const activitySchema = new mongoose.Schema(
  {
    document: { type: ObjectId, ref: 'Document', required: true },
    actor: { type: ObjectId, ref: 'User', required: true },
    type: { type: String, enum: TYPES, required: true },
    /** The other person, the new role or the new title, depending on the type. */
    person: { type: ObjectId, ref: 'User', default: null },
    detail: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

activitySchema.index({ document: 1, createdAt: -1 });

module.exports = mongoose.model('Activity', activitySchema);
