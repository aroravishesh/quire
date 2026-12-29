const Attempt = require('../models/Attempt');
const ApiError = require('../utils/ApiError');

/** Wrong passwords for one email, and new accounts altogether. */
const LIMITS = {
  login: { most: 20, minutes: 15, message: 'Too many attempts. Wait 15 minutes and try again.' },
  signup: { most: 200, minutes: 60, message: 'Many people are signing up right now. Please try again in an hour.' },
};

const keyOf = (kind, who) => `${kind}:${who}`;

async function assertMayTry(kind, who = 'all') {
  const { most, message } = LIMITS[kind];
  const found = await Attempt.findOne({ key: keyOf(kind, who), until: { $gt: new Date() } });
  if (found?.count >= most) throw new ApiError(429, 'TOO_MANY_ATTEMPTS', message);
}

async function countAttempt(kind, who = 'all') {
  const key = keyOf(kind, who);
  const now = new Date();
  // MongoDB can take a minute to clear an old entry, so do not add to one that has run out.
  await Attempt.deleteOne({ key, until: { $lte: now } });
  await Attempt.updateOne({ key }, { $inc: { count: 1 }, $setOnInsert: { until: new Date(now.getTime() + LIMITS[kind].minutes * 60_000) } }, { upsert: true });
}

const forgetAttempts = (kind, who = 'all') => Attempt.deleteOne({ key: keyOf(kind, who) });

module.exports = { assertMayTry, countAttempt, forgetAttempts };
