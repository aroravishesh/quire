const ApiError = require('../utils/ApiError');

const RANK = { viewer: 1, commenter: 2, editor: 3, owner: 4 };
const TOO_LITTLE = {
  commenter: 'You can view this document but not comment on it.',
  editor: 'You do not have permission to change this document.',
  owner: 'Only the owner can do this.',
};

const idOf = (ref) => String(ref?._id ?? ref);

/** 'owner' | 'editor' | 'commenter' | 'viewer' | null */
function roleOf(doc, userId) {
  if (idOf(doc.owner) === String(userId)) return 'owner';
  return doc.shares.find((s) => idOf(s.user) === String(userId))?.role ?? null;
}

/** Query conditions, so permission is checked in the same step as the write. */
const canRead = (userId) => ({ $or: [{ owner: userId }, { 'shares.user': userId }] });
const canEdit = (userId) => ({ $or: [{ owner: userId }, { shares: { $elemMatch: { user: userId, role: 'editor' } } }] });

/**
 * Someone without access gets "not found" rather than "forbidden", so document
 * ids cannot be probed. Someone with too little access is told what is missing.
 */
function assertRole(doc, userId, needed = 'viewer') {
  const role = doc && roleOf(doc, userId);
  if (!role || (doc.deletedAt && role !== 'owner')) throw ApiError.notFound();
  if (RANK[role] < RANK[needed]) throw ApiError.forbidden(TOO_LITTLE[needed]);
  return role;
}

module.exports = { assertRole, canEdit, canRead, idOf, roleOf };
