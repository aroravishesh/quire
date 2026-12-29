const ApiError = require('../utils/ApiError');

const idOf = (ref) => String(ref?._id ?? ref);

/** 'owner' | 'editor' | 'viewer' | null */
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
function assertRole(doc, userId, needed) {
  const role = doc && roleOf(doc, userId);
  if (!role || (doc.deletedAt && role !== 'owner')) throw ApiError.notFound();
  if (needed === 'owner' && role !== 'owner') throw ApiError.forbidden('Only the owner can do this.');
  if (needed === 'editor' && role === 'viewer') throw ApiError.forbidden('You can view this document but not change it.');
  return role;
}

module.exports = { assertRole, canEdit, canRead, roleOf };
