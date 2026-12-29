const Document = require('../models/Document');
const Presence = require('../models/Presence');
const ApiError = require('../utils/ApiError');
const { assertRole, roleOf } = require('./accessService');
const commentStamp = require('./commentService').stamp;
const documents = require('./documentService');

const PRESENT_FOR_MS = 20 * 1000;
const PERSON = 'name email title color';

/** Editors ask every second, so an ordinary check never reads the text. */
const load = (id, fields = '-content -text') => Document.findById(id).select(fields).populate('lastEditedBy', PERSON);

/** The operations after `version`, in order, or null if we no longer keep them all. */
function changesSince(doc, version) {
  if (version === doc.revision) return [];
  const missed = doc.recent.filter((batch) => batch.from >= version);
  return version < doc.revision && missed[0]?.from === version ? missed.map(({ steps, clientId }) => ({ steps, clientId })) : null;
}

async function others(doc, userId, cursor) {
  const now = new Date();
  await Presence.updateOne({ document: doc._id, user: userId }, { seenAt: now, cursor: cursor ?? null }, { upsert: true });
  const found = await Presence.find({ document: doc._id, user: { $ne: userId }, seenAt: { $gt: new Date(now - PRESENT_FOR_MS) } }).populate('user', PERSON);
  return found.filter((p) => p.user && roleOf(doc, p.user._id)).map((p) => ({ ...p.user.toPublic(), cursor: p.cursor }));
}

/**
 * Follows the model behind Google Docs. The database decides the order of
 * operations. An editor sends its own on top of the revision it has; if that is
 * not the latest, they are not saved, and it gets the ones it missed, merges and
 * sends again. Sending the same thing twice is safe, because the second time
 * the revision has moved on and the editor recognises its own operations.
 */
async function sync(id, userId, { version, clientId, steps = [], cursor }) {
  let doc = await load(id, steps.length ? '-text' : undefined);
  assertRole(doc, userId, steps.length ? 'editor' : 'viewer');
  let accepted = false;
  if (steps.length) {
    if (doc.deletedAt) throw new ApiError(409, 'IN_TRASH', 'This document is in the trash. Restore it to make changes.');
    documents.assertOpen(doc);
    accepted = await documents.applyChange(doc, userId, { version, steps, clientId });
  }
  if (steps.length || doc.revision !== version) doc = await load(id, '-content -text +recent');
  const role = assertRole(doc, userId);
  // A very large batch is not kept for others, but its sender still needs to hear that it was saved.
  const later = changesSince(doc, accepted ? version + steps.length : version);
  const changes = accepted && later ? [{ steps, clientId }, ...later] : later;
  const [here, comments] = await Promise.all([others(doc, userId, cursor), commentStamp(id)]);
  return {
    accepted, changes: changes ?? [], resync: !changes,
    revision: doc.revision, editedBy: doc.lastEditedBy?.name ?? null,
    role, title: doc.title, status: doc.status, deletedAt: doc.deletedAt, comments, here,
  };
}

module.exports = { sync };
