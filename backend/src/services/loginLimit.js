const LoginFailure = require('../models/LoginFailure');
const ApiError = require('../utils/ApiError');

const LIMIT = 20;
const WINDOW_MS = 15 * 60 * 1000;

async function assertMayTry(email) {
  const failures = await LoginFailure.findOne({ email, until: { $gt: new Date() } });
  if (failures?.count >= LIMIT) throw new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Too many attempts. Wait 15 minutes and try again.');
}

async function countFailure(email) {
  const now = new Date();
  // MongoDB can take a minute to clear an old entry, so do not add to one that has run out.
  await LoginFailure.deleteOne({ email, until: { $lte: now } });
  await LoginFailure.updateOne({ email }, { $inc: { count: 1 }, $setOnInsert: { until: new Date(now.getTime() + WINDOW_MS) } }, { upsert: true });
}

const forgetFailures = (email) => LoginFailure.deleteOne({ email });

module.exports = { assertMayTry, countFailure, forgetFailures };
