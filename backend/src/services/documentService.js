const Document = require('../models/Document');
const User = require('../models/User');
const Version = require('../models/Version');
const ApiError = require('../utils/ApiError');
const { assertRole, canEdit, canRead, roleOf } = require('./accessService');
const { EMPTY, parseContent } = require('./contentService');

const SNAPSHOT_EVERY_MS = 5 * 60 * 1000;
const MAX_VERSIONS = 50;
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
    trash: { owner: userId, deletedAt: { $ne: null } },
  }[view];
  const match = q ? { $regex: escapeRegex(q), $options: 'i' } : null;
  const filter = match ? { $and: [scope, { $or: [{ title: match }, { text: match }] }] } : scope;
  const docs = await Document.find(filter).select('-content').sort({ contentUpdatedAt: -1 }).limit(200).populate(PEOPLE);
  return docs.map((d) => summary(d, userId));
}

async function create(userId, { title, content, importedFrom = null }) {
  const parsed = parseContent(content ?? EMPTY);
  const doc = await Document.create({ title: title?.trim() || undefined, ...parsed, importedFrom, owner: userId, lastEditedBy: userId });
  await doc.populate(PEOPLE);
  return full(doc, userId);
}

const get = async (id, userId) => full(await load(id, userId), userId);

async function status(id, userId) {
  const doc = await Document.findById(id).select('-content -text');
  const role = assertRole(doc, userId);
  return { revision: doc.revision, role, title: doc.title, deletedAt: doc.deletedAt };
}

async function rename(id, userId, title) {
  await loadLive(id, userId, 'editor');
  const done = await Document.updateOne({ _id: id, deletedAt: null, ...canEdit(userId) }, { title: title.trim() || 'Untitled document' });
  if (!done.matchedCount) throw ApiError.notFound();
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
  return { revision: before.revision + 1, updatedAt: new Date() };
}

async function moveToTrash(id, userId) {
  await load(id, userId, 'owner');
  await Document.updateOne({ _id: id, owner: userId }, { deletedAt: new Date() });
}

async function restoreFromTrash(id, userId) {
  await load(id, userId, 'owner');
  await Document.updateOne({ _id: id, owner: userId }, { deletedAt: null });
  return get(id, userId);
}

async function deleteForever(id, userId) {
  const doc = await load(id, userId, 'owner');
  if (!doc.deletedAt) throw ApiError.badRequest('Move the document to the trash first.', 'NOT_IN_TRASH');
  await Version.deleteMany({ document: id });
  await Document.deleteOne({ _id: id, owner: userId });
}

/** Gives someone access, or changes the access they already have. */
async function share(id, userId, { email, role }) {
  const doc = await loadLive(id, userId, 'owner');
  const target = await User.findOne({ email });
  if (!target) throw new ApiError(404, 'USER_NOT_FOUND', `No one here uses ${email}.`);
  if (target._id.equals(doc.owner._id)) throw ApiError.badRequest('You already own this document.', 'ALREADY_OWNER');

  const changed = await Document.updateOne({ _id: id, 'shares.user': target._id }, { $set: { 'shares.$.role': role } });
  if (!changed.matchedCount) {
    await Document.updateOne({ _id: id, 'shares.user': { $ne: target._id } }, { $push: { shares: { user: target._id, role } } });
  }
  return get(id, userId);
}

/** The owner can remove anyone; everyone else can only remove themselves. */
async function unshare(id, userId, targetId) {
  await load(id, userId, String(userId) === targetId ? 'viewer' : 'owner');
  await Document.updateOne({ _id: id }, { $pull: { shares: { user: targetId } } });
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
  return get(id, userId);
}

module.exports = {
  create, deleteForever, get, list, moveToTrash, rename, restoreFromTrash, restoreVersion,
  saveContent, share, status, unshare, version, versions,
};
