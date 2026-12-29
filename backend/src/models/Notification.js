const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const notificationSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    actor: { type: ObjectId, ref: 'User', required: true },
    document: { type: ObjectId, ref: 'Document', required: true },
    type: { type: String, enum: ['shared', 'owner_changed', 'status_changed', 'commented'], required: true },
    detail: { type: String, default: '' },
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

notificationSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
