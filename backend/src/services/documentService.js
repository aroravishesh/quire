const { Types } = require('mongoose');
const Activity = require('../models/Activity');
const Comment = require('../models/Comment');
const Document = require('../models/Document');
const Notification = require('../models/Notification');
const User = require('../models/User');
const Version = require('../models/Version');
const ApiError = require('../utils/ApiError');
const { assertRole, canEdit, canRead, isCurrent, roleOf, sharedWith } = require('./accessService');
const { log, logEdit, notify } = require('./activityService');
const { applySteps, EMPTY, parseContent } = require('./contentService');

const SNAPSHOT_EVERY_MS = 5 * 60 * 1000;
const MAX_VERSIONS = 50;
const PAGE = 50;
const KEEP_BATCHES = 100;
const MAX_KEPT_BATCH_BYTES = 50 * 1024;
const PEOPLE = [
  { path: 'owner', select: 'name email title color' },
  { path: 'shares.user', select: 'name email title color' },
  { path: 'lastEditedBy', select: 'name email title color' },
];

/** One line of the text for lists, without repeating a heading that is the same as the title. */
function excerpt({ title, text }) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines[0] === title) lines.shift();
  return lines.join(' · ').slice(0, 160);
}

const person = (u) => (u?.toPublic ? u.toPublic() : null);

function summary(doc, userId) {
  return {
    id: String(doc._id),
    title: doc.title,
    excerpt: excerpt({ title: doc.title, text: doc.preview }),
    role: roleOf(doc, userId),
    owner: person(doc.owner),
    people: doc.shares.filter((s) => s.user).map((s) => ({ user: person(s.user), role: s.role, expiresAt: s.expiresAt, expired: !isCurrent(s) })),
    status: doc.status,
    lastEditedBy: person(doc.lastEditedBy),
    starred: doc.starredBy.some((u) => String(u) === String(userId)),
    importedFrom: doc.importedFrom,
    revision: doc.revision,
    updatedAt: doc.contentUpdatedAt,
    createdAt: doc.createdAt,
    deletedAt: doc.deletedAt,
  };
}

const full = (doc, userId) => ({ ...summary(doc, userId), content: doc.content });

async function load(id, userId, needed = 'viewer') {
  const doc = await Document.findById(id).populate(PEOPLE);
  assertRole(doc, userId, needed);
  return doc;
}

/** For changes to a document's content or name, which nobody may make while it is in the trash. */
async function loadLive(id, userId, needed) {
  const doc = await load(id, userId, needed);
  if (doc.deletedAt) throw new ApiError(409, 'IN_TRASH', 'This document is in the trash. Restore it to make changes.');
  return doc;
}

const assertOpen = (doc) => {
  if (doc.status === 'approved') throw new ApiError(409, 'APPROVED', 'This document is approved and locked. The owner can reopen it.');
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function list(userId, { view = 'all', q = '', sort = 'recent', page = 0 }) {
  const scope = {
    all: { ...canRead(userId), deletedAt: null },
    owned: { owner: userId, deletedAt: null },
    shared: { ...sharedWith(userId), deletedAt: null },
    starred: { ...canRead(userId), starredBy: userId, deletedAt: null },
    trash: { owner: userId, deletedAt: { $ne: null } },
  }[view];
  const match = q ? { $regex: escapeRegex(q), $options: 'i' } : null;
  const filter = match ? { $and: [scope, { $or: [{ title: match }, { text: match }] }] } : scope;
  const docs = await Document.find(filter)
    .select('-content -text')
    .sort(sort === 'title' ? { title: 1, _id: 1 } : { contentUpdatedAt: -1, _id: -1 })
    .collation({ locale: 'en', strength: 2 })
    // One more than a page, to know whether there is another.
    .skip(page * PAGE).limit(PAGE + 1).populate(PEOPLE);
  return { documents: docs.slice(0, PAGE).map((d) => summary(d, userId)), more: docs.length > PAGE };
}

/** The numbers at the top of the library. */
async function overview(userId) {
  const live = { deletedAt: null };
  const [owned, shared, starred, mine] = await Promise.all([
    Document.countDocuments({ owner: userId, ...live }),
    Document.countDocuments({ ...sharedWith(userId), ...live }),
    Document.countDocuments({ ...canRead(userId), starredBy: userId, ...live }),
    Document.distinct('_id', { ...canRead(userId), ...live }),
  ]);
  const openComments = await Comment.countDocuments({ document: { $in: mine }, parent: null, resolvedAt: null });
  return { owned, shared, starred, openComments };
}

async function create(userId, { title, content, importedFrom = null }, how = importedFrom ? 'imported' : 'created') {
  const parsed = parseContent(content ?? EMPTY);
  const doc = await Document.create({ title: title?.trim() || undefined, ...parsed, importedFrom, owner: userId, lastEditedBy: userId });
  await log(doc._id, userId, how, { detail: importedFrom ?? '' });
  await doc.populate(PEOPLE);
  return full(doc, userId);
}

/** A private copy that belongs to whoever made it. Comments, history and sharing stay with the original. */
async function copy(id, userId) {
  const doc = await loadLive(id, userId, 'viewer');
  return create(userId, { title: `Copy of ${doc.title}`.slice(0, 200), content: doc.content }, 'copied');
}

async function setStar(id, userId, starred) {
  await load(id, userId);
  await Document.updateOne({ _id: id }, { [starred ? '$addToSet' : '$pull']: { starredBy: userId } }, { timestamps: false });
}

const get = async (id, userId) => full(await load(id, userId), userId);

async function rename(id, userId, title) {
  const before = await loadLive(id, userId, 'editor');
  assertOpen(before);
  const next = title.trim() || 'Untitled document';
  const done = await Document.updateOne({ _id: id, deletedAt: null, status: { $ne: 'approved' }, ...canEdit(userId) }, { title: next });
  if (!done.matchedCount) throw ApiError.notFound();
  if (next !== before.title) await log(id, userId, 'renamed', { detail: next });
  return get(id, userId);
}

/** Keeps the replaced content every few minutes, not one copy per keystroke. */
async function snapshot(before, always) {
  const recent = before.lastSnapshotAt && Date.now() - before.lastSnapshotAt < SNAPSHOT_EVERY_MS;
  if (!before.text || (!always && recent)) return;

  await Version.create({
    document: before._id, content: before.content, text: before.text, revision: before.revision,
    editedBy: before.lastEditedBy, editedAt: before.contentUpdatedAt,
  });
  await Document.updateOne({ _id: before._id }, { lastSnapshotAt: new Date() });
  const extra = await Version.find({ document: before._id }).sort({ revision: -1 }).skip(MAX_VERSIONS).select('_id');
  if (extra.length) await Version.deleteMany({ _id: { $in: extra.map((v) => v._id) } });
}

/**
 * Adds one editor's operations to the document, if they build on its latest
 * revision. Returns false if someone else got there first: the editor then
 * merges what it missed and tries again. This is how two people can type at once.
 */
async function applyChange(doc, userId, { version, steps, clientId }) {
  if (doc.revision !== version) return false;
  const next = applySteps(doc.content, steps);
  const batch = { from: version, to: version + steps.length, clientId, steps };
  const small = Buffer.byteLength(JSON.stringify(steps)) <= MAX_KEPT_BATCH_BYTES;
  const before = await Document.findOneAndUpdate(
    { _id: doc._id, revision: version, deletedAt: null, status: { $ne: 'approved' }, ...canEdit(userId) },
    {
      $set: { ...next, revision: batch.to, lastEditedBy: userId, contentUpdatedAt: new Date(), ...(!small && { recent: [] }) },
      ...(small && { $push: { recent: { $each: [batch], $slice: -KEEP_BATCHES } } }),
    },
    { returnDocument: 'before' },
  );
  if (!before) return false;
  await snapshot(before, false);
  await logEdit(doc._id, userId);
  return true;
}

/**
 * Saves content only if nobody else saved since `baseRevision`. The check, the
 * permission and the write are one database operation, so two people saving at
 * the same moment cannot silently overwrite each other.
 */
async function saveContent(id, userId, { content, baseRevision, alwaysSnapshot = false }) {
  const parsed = parseContent(content);
  const before = await Document.findOneAndUpdate(
    { _id: id, revision: baseRevision, deletedAt: null, status: { $ne: 'approved' }, ...canEdit(userId) },
    // Replacing everything is not an operation others can merge, so open editors reload.
    { $set: { ...parsed, recent: [], lastEditedBy: userId, contentUpdatedAt: new Date() }, $inc: { revision: 1 } },
    { returnDocument: 'before' },
  );
  if (!before) {
    const current = await loadLive(id, userId, 'editor');
    assertOpen(current);
    throw new ApiError(409, 'REVISION_CONFLICT', 'Someone else saved a newer version of this document.', {
      revision: current.revision, editedBy: person(current.lastEditedBy),
    });
  }
  await snapshot(before, alwaysSnapshot);
  await logEdit(id, userId);
  return { revision: before.revision + 1, updatedAt: new Date() };
}

async function moveToTrash(id, userId) {
  await load(id, userId, 'owner');
  await Document.updateOne({ _id: id, owner: userId }, { deletedAt: new Date() });
  await log(id, userId, 'trashed');
}

async function restoreFromTrash(id, userId) {
  await load(id, userId, 'owner');
  await Document.updateOne({ _id: id, owner: userId }, { deletedAt: null });
  await log(id, userId, 'restored');
  return get(id, userId);
}

async function deleteForever(id, userId) {
  const doc = await load(id, userId, 'owner');
  if (!doc.deletedAt) throw ApiError.badRequest('Move the document to the trash first.', 'NOT_IN_TRASH');
  await Promise.all([Version, Comment, Activity, Notification].map((Model) => Model.deleteMany({ document: id })));
  await Document.deleteOne({ _id: id, owner: userId });
}

/** Gives someone access, or changes the access they already have. */
async function share(id, userId, { email, role, expiresAt }) {
  const doc = await loadLive(id, userId, 'owner');
  const target = await User.findOne({ email });
  if (!target) throw new ApiError(404, 'USER_NOT_FOUND', `No one here uses ${email}.`);
  if (target._id.equals(doc.owner._id)) throw ApiError.badRequest('You already own this document.', 'ALREADY_OWNER');

  // Choosing a role for someone whose access has ended gives it back.
  const existing = doc.shares.find((s) => s.user?._id.equals(target._id));
  if (existing && !isCurrent(existing) && expiresAt === undefined) expiresAt = null;

  const changed = await Document.updateOne({ _id: id, owner: userId, 'shares.user': target._id }, { $set: { 'shares.$.role': role, ...(expiresAt !== undefined && { 'shares.$.expiresAt': expiresAt }) } });
  if (changed.matchedCount) {
    await log(id, userId, 'role_changed', { person: target._id, detail: role });
  } else {
    const added = await Document.updateOne({ _id: id, owner: userId, 'shares.user': { $ne: target._id } }, { $push: { shares: { user: target._id, role, expiresAt } } });
    if (!added.matchedCount) return get(id, userId);
    await log(id, userId, 'shared', { person: target._id, detail: role });
    await notify([target._id], { actor: userId, document: id, type: 'shared', detail: role });
  }
  return get(id, userId);
}

/** The owner can remove anyone; everyone else can only remove themselves. */
async function unshare(id, userId, targetId) {
  const leaving = String(userId) === targetId;
  await load(id, userId, leaving ? 'viewer' : 'owner');
  const done = await Document.updateOne({ _id: id }, { $pull: { shares: { user: targetId }, starredBy: targetId } });
  if (!done.modifiedCount) return;
  await Notification.deleteMany({ document: id, user: targetId });
  await log(id, userId, leaving ? 'left' : 'access_removed', { person: targetId });
}

/** Editors move work between draft and review. Approving, and reopening what was approved, is for the owner. */
async function setStatus(id, userId, next) {
  const doc = await loadLive(id, userId, 'editor');
  if (doc.status === next) return get(id, userId);
  if (next === 'approved' || doc.status === 'approved') assertRole(doc, userId, 'owner');
  const done = await Document.updateOne({ _id: id, status: doc.status }, { status: next });
  if (!done.matchedCount) throw new ApiError(409, 'STATUS_CHANGED', 'Someone else just changed the status. Look again.');
  await log(id, userId, 'status_changed', { detail: next });
  const others = doc.shares.filter((s) => s.user && isCurrent(s)).map((s) => s.user._id);
  await notify(next === 'approved' ? [doc.owner._id, ...others] : [doc.owner._id], { actor: userId, document: id, type: 'status_changed', detail: next });
  return get(id, userId);
}

/** Hands the document to someone who already has access. The old owner stays on as an editor. */
async function transfer(id, userId, targetId) {
  const doc = await loadLive(id, userId, 'owner');
  if (!roleOf(doc, targetId)) throw ApiError.badRequest('Share the document with this person first.', 'NOT_SHARED');
  const target = new Types.ObjectId(String(targetId));
  // Computed by the database from the list as it is now, so a change made at the same moment is kept.
  const others = { $filter: { input: '$shares', cond: { $ne: ['$$this.user', target] } } };
  const done = await Document.updateOne(
    { _id: id, owner: userId, ...sharedWith(target) },
    [{ $set: { owner: target, shares: { $concatArrays: [others, [{ user: userId, role: 'editor', expiresAt: null }]] } } }],
    { updatePipeline: true },
  );
  if (!done.matchedCount) throw ApiError.notFound();
  await log(id, userId, 'owner_changed', { person: targetId });
  await notify([targetId], { actor: userId, document: id, type: 'owner_changed' });
  return get(id, userId);
}

/** History can hold text that was since removed, so people who can only view do not see it. */
async function versions(id, userId) {
  await load(id, userId, 'editor');
  const found = await Version.find({ document: id }).select('-content').sort({ revision: -1 }).populate('editedBy', 'name email title color');
  return found.map((v) => ({
    id: String(v._id), revision: v.revision, editedBy: person(v.editedBy), editedAt: v.editedAt,
    excerpt: excerpt({ text: v.text }).slice(0, 120), words: v.text.split(/\s+/).filter(Boolean).length,
  }));
}

async function version(id, userId, versionId) {
  await load(id, userId, 'editor');
  const found = await Version.findOne({ _id: versionId, document: id });
  if (!found) throw ApiError.notFound('This version no longer exists.');
  return { id: String(found._id), revision: found.revision, editedAt: found.editedAt, content: found.content };
}

async function restoreVersion(id, userId, versionId, baseRevision) {
  const { content } = await version(id, userId, versionId);
  await saveContent(id, userId, { content, baseRevision, alwaysSnapshot: true });
  await log(id, userId, 'version_restored');
  return get(id, userId);
}

module.exports = {
  applyChange, assertOpen, copy, create, deleteForever, get, list, load, moveToTrash, overview, rename, restoreFromTrash,
  restoreVersion, saveContent, setStar, setStatus, share, transfer, unshare, version, versions,
};
