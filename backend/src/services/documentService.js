const Activity = require('../models/Activity');
const Comment = require('../models/Comment');
const Document = require('../models/Document');
const Notification = require('../models/Notification');
const Presence = require('../models/Presence');
const User = require('../models/User');
const Version = require('../models/Version');
const ApiError = require('../utils/ApiError');
const { assertRole, canEdit, canRead, roleOf } = require('./accessService');
const { log, logEdit, notify } = require('./activityService');
const commentStamp = require('./commentService').stamp;
const { EMPTY, parseContent } = require('./contentService');

const SNAPSHOT_EVERY_MS = 5 * 60 * 1000;
const MAX_VERSIONS = 50;
const PRESENT_FOR_MS = 20 * 1000;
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
    excerpt: excerpt(doc),
    role: roleOf(doc, userId),
    owner: person(doc.owner),
    people: doc.shares.filter((s) => s.user).map((s) => ({ user: person(s.user), role: s.role })),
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

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function list(userId, { view = 'all', q = '' }) {
  const scope = {
    all: { ...canRead(userId), deletedAt: null },
    owned: { owner: userId, deletedAt: null },
    shared: { 'shares.user': userId, deletedAt: null },
    starred: { ...canRead(userId), starredBy: userId, deletedAt: null },
    trash: { owner: userId, deletedAt: { $ne: null } },
  }[view];
  const match = q ? { $regex: escapeRegex(q), $options: 'i' } : null;
  const filter = match ? { $and: [scope, { $or: [{ title: match }, { text: match }] }] } : scope;
  const docs = await Document.find(filter).select('-content').sort({ contentUpdatedAt: -1 }).limit(200).populate(PEOPLE);
  return docs.map((d) => summary(d, userId));
}

/** The numbers at the top of the library. */
async function overview(userId) {
  const live = { deletedAt: null };
  const [owned, shared, starred, mine] = await Promise.all([
    Document.countDocuments({ owner: userId, ...live }),
    Document.countDocuments({ 'shares.user': userId, ...live }),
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

/** An open editor calls this every few seconds: it says "I am here" and learns what changed. */
async function checkIn(id, userId) {
  const doc = await Document.findById(id).select('-content -text');
  const role = assertRole(doc, userId);
  const now = new Date();
  await Presence.updateOne({ document: id, user: userId }, { seenAt: now }, { upsert: true });
  const [here, comments] = await Promise.all([
    Presence.find({ document: id, user: { $ne: userId }, seenAt: { $gt: new Date(now - PRESENT_FOR_MS) } }).populate('user', 'name email title color'),
    commentStamp(id),
  ]);
  return {
    revision: doc.revision, role, title: doc.title, deletedAt: doc.deletedAt, comments,
    here: here.filter((p) => p.user && roleOf(doc, p.user._id)).map((p) => person(p.user)),
  };
}

async function rename(id, userId, title) {
  const before = await loadLive(id, userId, 'editor');
  const next = title.trim() || 'Untitled document';
  const done = await Document.updateOne({ _id: id, deletedAt: null, ...canEdit(userId) }, { title: next });
  if (!done.matchedCount) throw ApiError.notFound();
  if (next !== before.title) await log(id, userId, 'renamed', { detail: next });
  return get(id, userId);
}

/** Keeps the replaced content, but not one copy per keystroke. */
async function snapshot(before, userId, always) {
  const recent = before.lastSnapshotAt && Date.now() - before.lastSnapshotAt < SNAPSHOT_EVERY_MS;
  const sameAuthor = String(before.lastEditedBy) === String(userId);
  if (!before.text || (!always && recent && sameAuthor)) return;

  await Version.create({
    document: before._id, content: before.content, text: before.text, revision: before.revision,
    editedBy: before.lastEditedBy, editedAt: before.contentUpdatedAt,
  });
  await Document.updateOne({ _id: before._id }, { lastSnapshotAt: new Date() });
  const extra = await Version.find({ document: before._id }).sort({ revision: -1 }).skip(MAX_VERSIONS).select('_id');
  if (extra.length) await Version.deleteMany({ _id: { $in: extra.map((v) => v._id) } });
}

/**
 * Saves content only if nobody else saved since `baseRevision`. The check, the
 * permission and the write are one database operation, so two people saving at
 * the same moment cannot silently overwrite each other.
 */
async function saveContent(id, userId, { content, baseRevision, alwaysSnapshot = false }) {
  const parsed = parseContent(content);
  const before = await Document.findOneAndUpdate(
    { _id: id, revision: baseRevision, deletedAt: null, ...canEdit(userId) },
    { $set: { ...parsed, lastEditedBy: userId, contentUpdatedAt: new Date() }, $inc: { revision: 1 } },
    { returnDocument: 'before' },
  );
  if (!before) {
    const current = await loadLive(id, userId, 'editor');
    throw new ApiError(409, 'REVISION_CONFLICT', 'Someone else saved a newer version of this document.', {
      revision: current.revision, editedBy: person(current.lastEditedBy),
    });
  }
  await snapshot(before, userId, alwaysSnapshot);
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
  await Promise.all([Version, Comment, Activity, Notification, Presence].map((Model) => Model.deleteMany({ document: id })));
  await Document.deleteOne({ _id: id, owner: userId });
}

/** Gives someone access, or changes the access they already have. */
async function share(id, userId, { email, role }) {
  const doc = await loadLive(id, userId, 'owner');
  const target = await User.findOne({ email });
  if (!target) throw new ApiError(404, 'USER_NOT_FOUND', `No one here uses ${email}.`);
  if (target._id.equals(doc.owner._id)) throw ApiError.badRequest('You already own this document.', 'ALREADY_OWNER');

  const changed = await Document.updateOne({ _id: id, 'shares.user': target._id }, { $set: { 'shares.$.role': role } });
  if (changed.matchedCount) {
    await log(id, userId, 'role_changed', { person: target._id, detail: role });
  } else {
    await Document.updateOne({ _id: id, 'shares.user': { $ne: target._id } }, { $push: { shares: { user: target._id, role } } });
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

/** Hands the document to someone who already has access. The old owner stays on as an editor. */
async function transfer(id, userId, targetId) {
  const doc = await loadLive(id, userId, 'owner');
  if (!doc.shares.some((s) => s.user?._id.equals(targetId))) throw ApiError.badRequest('Share the document with this person first.', 'NOT_SHARED');
  const shares = doc.shares.filter((s) => s.user && !s.user._id.equals(targetId)).map((s) => ({ user: s.user._id, role: s.role }));
  const done = await Document.updateOne(
    { _id: id, owner: userId, 'shares.user': targetId },
    { owner: targetId, shares: [...shares, { user: userId, role: 'editor' }] },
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
  checkIn, copy, create, deleteForever, get, list, load, moveToTrash, overview, rename, restoreFromTrash,
  restoreVersion, saveContent, setStar, share, transfer, unshare, version, versions,
};
