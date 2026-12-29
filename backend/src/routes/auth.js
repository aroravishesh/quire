const bcrypt = require('bcryptjs');
const { Router } = require('express');
const { body } = require('express-validator');
const { endSession, requireUser, startSession } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const User = require('../models/User');
const { listNotifications, markAllRead } = require('../services/activityService');
const { assertMayTry, countFailure, forgetFailures } = require('../services/loginLimit');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const router = Router();

router.post(
  '/login',
  validate(
    body('email').isString().trim().toLowerCase().isEmail().withMessage('Enter a valid email address.'),
    body('password').isString().isLength({ min: 1, max: 200 }).withMessage('Enter your password.'),
  ),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user?.demo) await assertMayTry(email);
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      await countFailure(email);
      throw new ApiError(401, 'BAD_CREDENTIALS', 'That email and password do not match.');
    }
    await forgetFailures(email);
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
