const Comment = require('../models/Comment');
const Document = require('../models/Document');
const ApiError = require('../utils/ApiError');
const { assertRole, idOf } = require('./accessService');
const { log, notify } = require('./activityService');

const PERSON = 'name email title color';

const present = (c) => ({
  id: String(c._id), body: c.body, quote: c.quote, author: c.author?.toPublic() ?? null, at: c.createdAt,
  resolvedAt: c.resolvedAt, resolvedBy: c.resolvedBy?.toPublic() ?? null,
});

async function open(id, userId, needed) {
  const doc = await Document.findById(id).select('owner shares deletedAt');
  assertRole(doc, userId, needed);
  if (doc.deletedAt && needed !== 'viewer') throw new ApiError(409, 'IN_TRASH', 'This document is in the trash. Restore it to make changes.');
  return doc;
}

/** Threads, newest first, each with its replies in the order they were written. */
async function list(id, userId) {
  await open(id, userId, 'viewer');
  const all = await Comment.find({ document: id }).sort({ createdAt: 1 }).populate('author resolvedBy', PERSON);
  const replies = Map.groupBy(all.filter((c) => c.parent), (c) => String(c.parent));
  return all.filter((c) => !c.parent).reverse().map((c) => ({ ...present(c), replies: (replies.get(String(c._id)) ?? []).map(present) }));
}

async function thread(id, commentId) {
  const found = await Comment.findOne({ _id: commentId, document: id, parent: null });
  if (!found) throw ApiError.notFound('This comment no longer exists.');
  return found;
}

async function add(id, userId, { body, quote = '', parent = null }) {
  const doc = await open(id, userId, 'commenter');
  const root = parent && (await thread(id, parent));
  await Comment.create({ document: id, author: userId, body, quote: root ? '' : quote, parent: root?._id ?? null });

  if (!root) await log(id, userId, 'commented', { detail: body.slice(0, 120) });
  const inThread = root ? await Comment.distinct('author', { $or: [{ _id: root._id }, { parent: root._id }] }) : [];
  const stillHere = new Set([idOf(doc.owner), ...doc.shares.map((s) => idOf(s.user))]);
  await notify([doc.owner, ...inThread].filter((u) => stillHere.has(idOf(u))), { actor: userId, document: id, type: 'commented', detail: body.slice(0, 120) });
  return list(id, userId);
}

async function setResolved(id, userId, commentId, resolved) {
  await open(id, userId, 'commenter');
  const root = await thread(id, commentId);
  if (!!root.resolvedAt !== resolved) {
    root.set({ resolvedAt: resolved ? new Date() : null, resolvedBy: resolved ? userId : null });
    await root.save();
    if (resolved) await log(id, userId, 'resolved', { detail: root.body.slice(0, 120) });
  }
  return list(id, userId);
}

/** People delete their own comments; the owner can delete any. Deleting the first one removes its thread. */
async function remove(id, userId, commentId) {
  const doc = await open(id, userId, 'commenter');
  const found = await Comment.findOne({ _id: commentId, document: id });
  if (!found) throw ApiError.notFound('This comment no longer exists.');
  if (![idOf(found.author), idOf(doc.owner)].includes(String(userId))) throw ApiError.forbidden('You can only delete your own comments.');
  await Comment.deleteMany({ document: id, $or: [{ _id: found._id }, { parent: found._id }] });
  return list(id, userId);
}

/** Changes whenever a comment is added, resolved or removed, so an open editor knows to ask again. */
async function stamp(id) {
  const [latest, count] = await Promise.all([Comment.findOne({ document: id }).sort({ updatedAt: -1 }).select('updatedAt'), Comment.countDocuments({ document: id })]);
  return `${count}-${latest?.updatedAt.getTime() ?? 0}`;
}

module.exports = { add, list, remove, setResolved, stamp };
