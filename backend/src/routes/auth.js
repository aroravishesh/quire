const bcrypt = require('bcryptjs');
const { Router } = require('express');
const { body } = require('express-validator');
const { endSession, requireUser, startSession } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const Document = require('../models/Document');
const User = require('../models/User');
const { canRead } = require('../services/accessService');
const { listNotifications, markAllRead } = require('../services/activityService');
const { assertMayTry, countAttempt, forgetAttempts } = require('../services/attemptLimit');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const router = Router();
const COLORS = ['#1a2670', '#0e8a5f', '#8a2f6b', '#2563eb', '#b45309', '#0f766e', '#6d28d9', '#be123c'];
const email = () => body('email').isString().trim().toLowerCase().isEmail().withMessage('Enter a valid email address.');

router.post(
  '/signup',
  validate(
    body('name').isString().trim().isLength({ min: 1, max: 80 }).withMessage('Enter your name, up to 80 characters.'),
    email(),
    // bcrypt only reads the first 72 bytes, so a longer password would give a false sense of strength.
    body('password').isString().custom((p) => p.length >= 8 && Buffer.byteLength(p) <= 72).withMessage('Use a password of 8 to 72 characters.'),
  ),
  asyncHandler(async (req, res) => {
    await assertMayTry('signup');
    const { name, password } = req.body;
    const passwordHash = await bcrypt.hash(password, 10);
    let user;
    try {
      user = await User.create({ name, email: req.body.email, passwordHash, color: COLORS[Math.floor(Math.random() * COLORS.length)] });
    } catch (err) {
      if (err.code === 11000) throw new ApiError(409, 'EMAIL_TAKEN', 'There is already an account with this email. Sign in instead.');
      throw err;
    }
    await countAttempt('signup');
    startSession(res, user);
    res.status(201).json({ user: user.toPublic() });
  }),
);

router.post(
  '/login',
  validate(
    email(),
    body('password').isString().isLength({ min: 1, max: 200 }).withMessage('Enter your password.'),
  ),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user?.demo) await assertMayTry('login', email);
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      await countAttempt('login', email);
      throw new ApiError(401, 'BAD_CREDENTIALS', 'That email and password do not match.');
    }
    await forgetAttempts('login', email);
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

/**
 * People to suggest when sharing: the demo people, and those this person already
 * shares a document with. Never everyone, because that would hand out strangers' emails.
 */
router.get('/people', requireUser, asyncHandler(async (req, res) => {
  const me = req.user._id;
  const shared = await Document.find({ deletedAt: null, ...canRead(me) }).select('owner shares.user').limit(200);
  const known = shared.flatMap((d) => [d.owner, ...d.shares.map((s) => s.user)]);
  const users = await User.find({ _id: { $ne: me }, $or: [{ demo: true }, { _id: { $in: known } }] }).sort({ name: 1 }).limit(50);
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
