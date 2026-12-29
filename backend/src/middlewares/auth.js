const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const COOKIE = 'quire_session';
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.isProduction, path: '/' };

function startSession(res, user) {
  const token = jwt.sign({ sub: String(user._id), v: user.sessionVersion }, config.jwtSecret, { expiresIn: `${config.sessionDays}d` });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: config.sessionDays * 24 * 60 * 60 * 1000 });
}

const endSession = (res) => res.clearCookie(COOKIE, cookieOptions);

const requireUser = asyncHandler(async (req, res, next) => {
  let session;
  try {
    session = jwt.verify(req.cookies[COOKIE] ?? '', config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw ApiError.unauthorized();
  }
  req.user = await User.findById(session.sub);
  if (!req.user || req.user.sessionVersion !== session.v) throw ApiError.unauthorized();
  next();
});

module.exports = { endSession, requireUser, startSession };
