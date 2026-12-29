const bcrypt = require('bcryptjs');
const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const { body } = require('express-validator');
const config = require('../config');
const { endSession, requireUser, startSession } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const User = require('../models/User');
const { listNotifications, markAllRead } = require('../services/activityService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const router = Router();

/** Only failed attempts count, per account: requests arrive through the web app's proxy, so IPs are shared. */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  skip: () => config.env === 'test',
  keyGenerator: (req) => String(req.body.email),
  handler: (req, res, next) => next(new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Too many attempts. Wait 15 minutes and try again.')),
});

router.post(
  '/login',
  validate(
    body('email').isString().trim().toLowerCase().isEmail().withMessage('Enter a valid email address.'),
    body('password').isString().isLength({ min: 1, max: 200 }).withMessage('Enter your password.'),
  ),
  loginLimiter,
  asyncHandler(async (req, res) => {
    const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
      throw new ApiError(401, 'BAD_CREDENTIALS', 'That email and password do not match.');
    }
    startSession(res, user);
    res.json({ user: user.toPublic() });
  }),
);

router.post('/logout', (req, res) => {
  endSession(res);
  res.status(204).end();
});

/** Ends this person's sessions on every device. */
router.post('/logout-everywhere', requireUser, asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { sessionVersion: 1 } });
  endSession(res);
  res.status(204).end();
}));

router.get('/me', requireUser, (req, res) => res.json({ user: req.user.toPublic() }));

/** The workspace directory, used to suggest people when sharing. */
router.get('/people', requireUser, asyncHandler(async (req, res) => {
  const users = await User.find({ _id: { $ne: req.user._id } }).sort({ name: 1 }).limit(100);
  res.json({ people: users.map((u) => u.toPublic()) });
}));

router.get('/notifications', requireUser, asyncHandler(async (req, res) => {
  res.json({ notifications: await listNotifications(req.user._id) });
}));

router.post('/notifications/read', requireUser, asyncHandler(async (req, res) => {
  await markAllRead(req.user._id);
  res.status(204).end();
}));

module.exports = router;
