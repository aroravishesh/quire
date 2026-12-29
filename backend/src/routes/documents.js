const { Router } = require('express');
const { body, param, query } = require('express-validator');
const multer = require('multer');
const config = require('../config');
const { requireUser } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { ROLES, STATUSES } = require('../models/Document');
const { activityCsv, listActivity } = require('../services/activityService');
const comments = require('../services/commentService');
const documents = require('../services/documentService');
const { sync } = require('../services/syncService');
const { convertFile } = require('../services/importService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const router = Router();
const receive = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadBytes, files: 1 }, defParamCharset: 'utf8' }).single('file');

/** A broken upload is the sender's problem, not ours. */
const upload = (req, res, next) => receive(req, res, (err) => next(err && !(err instanceof multer.MulterError) ? ApiError.badRequest('The upload did not arrive in one piece. Please try again.', 'BAD_UPLOAD') : err));

const id = (name) => param(name).isMongoId().withMessage('That link does not look right.');
const title = () => body('title').isString().isLength({ max: 200 }).withMessage('Titles can be up to 200 characters.');
const revision = () => body('baseRevision').isInt({ min: 1 }).withMessage('The save is missing its starting revision.').toInt();

router.use(requireUser);

router.get(
  '/',
  validate(
    query('view').optional().isString().isIn(['all', 'owned', 'shared', 'starred', 'trash']).withMessage('Unknown list.'),
    query('q').optional().isString().trim().isLength({ max: 100 }).withMessage('Search for up to 100 characters.'),
    query('sort').optional().isString().isIn(['recent', 'title']).withMessage('Unknown order.'),
    query('page').optional().isInt({ min: 0, max: 1000 }).withMessage('Unknown page.').toInt(),
  ),
  asyncHandler(async (req, res) => {
    const { view, q, sort, page } = req.query;
    res.json(await documents.list(req.user._id, { view, q, sort, page }));
  }),
);

router.get('/overview', asyncHandler(async (req, res) => res.json(await documents.overview(req.user._id))));

router.post('/', validate(title().optional()), asyncHandler(async (req, res) => {
  const document = await documents.create(req.user._id, { title: req.body.title, content: req.body.content });
  res.status(201).json({ document });
}));

/** File in, new document out. */
router.post('/import', upload, asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Choose a file to import.', 'NO_FILE');
  const { title: name, content, warnings } = await convertFile(req.file);
  const document = await documents.create(req.user._id, { title: name, content, importedFrom: req.file.originalname.slice(0, 200) });
  res.status(201).json({ document, warnings });
}));

/** File in, content out. The editor inserts it at the cursor, so it can be undone like typing. */
router.post('/convert', upload, asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Choose a file to import.', 'NO_FILE');
  const { content, warnings } = await convertFile(req.file);
  res.json({ content, warnings });
}));

router.get('/:id', validate(id('id')), asyncHandler(async (req, res) => {
  res.json({ document: await documents.get(req.params.id, req.user._id) });
}));

/** The one call an open editor makes: here is what I typed and where I am; what did I miss? */
router.post(
  '/:id/sync',
  validate(
    id('id'),
    body('version').isInt({ min: 1 }).withMessage('The sync is missing its revision.').toInt(),
    body('clientId').isString().isLength({ min: 8, max: 64 }).withMessage('The sync is missing its client.'),
    body('steps').optional().isArray({ max: 1000 }).withMessage('That is too much to save at once.'),
    body('cursor').optional({ values: 'null' }).isObject().withMessage('Unknown cursor.'),
    body(['cursor.anchor', 'cursor.head']).optional().isInt({ min: 0, max: 10_000_000 }).withMessage('Unknown cursor.').toInt(),
  ),
  asyncHandler(async (req, res) => res.json(await sync(req.params.id, req.user._id, req.body))),
);

router.post('/:id/copy', validate(id('id')), asyncHandler(async (req, res) => {
  res.status(201).json({ document: await documents.copy(req.params.id, req.user._id) });
}));

router.put('/:id/star', validate(id('id'), body('starred').isBoolean({ strict: true })), asyncHandler(async (req, res) => {
  await documents.setStar(req.params.id, req.user._id, req.body.starred);
  res.status(204).end();
}));

router.patch('/:id/title', validate(id('id'), title()), asyncHandler(async (req, res) => {
  res.json({ document: await documents.rename(req.params.id, req.user._id, req.body.title) });
}));

router.put('/:id/content', validate(id('id'), revision(), body('overwrite').optional().isBoolean({ strict: true })), asyncHandler(async (req, res) => {
  const { content, baseRevision, overwrite } = req.body;
  res.json(await documents.saveContent(req.params.id, req.user._id, { content, baseRevision, alwaysSnapshot: overwrite === true }));
}));

router.delete('/:id', validate(id('id')), asyncHandler(async (req, res) => {
  await documents.moveToTrash(req.params.id, req.user._id);
  res.status(204).end();
}));

router.post('/:id/restore', validate(id('id')), asyncHandler(async (req, res) => {
  res.json({ document: await documents.restoreFromTrash(req.params.id, req.user._id) });
}));

router.delete('/:id/permanent', validate(id('id')), asyncHandler(async (req, res) => {
  await documents.deleteForever(req.params.id, req.user._id);
  res.status(204).end();
}));

router.put(
  '/:id/shares',
  validate(
    id('id'),
    body('email').isString().trim().toLowerCase().isEmail().withMessage('Enter a valid email address.'),
    body('role').isString().isIn(ROLES).withMessage('Choose "Can view", "Can comment" or "Can edit".'),
    body('expiresAt').optional({ values: 'null' }).isISO8601().withMessage('Choose a valid date.').bail()
      .custom((date) => new Date(date) > new Date()).withMessage('Choose a date in the future.'),
  ),
  asyncHandler(async (req, res) => res.json({ document: await documents.share(req.params.id, req.user._id, req.body) })),
);

router.delete('/:id/shares/:userId', validate(id('id'), id('userId')), asyncHandler(async (req, res) => {
  await documents.unshare(req.params.id, req.user._id, req.params.userId);
  res.status(204).end();
}));

router.put('/:id/owner', validate(id('id'), body('userId').isMongoId().withMessage('Choose a person.')), asyncHandler(async (req, res) => {
  res.json({ document: await documents.transfer(req.params.id, req.user._id, req.body.userId) });
}));

/** The audit trail names everyone involved, so it is for people who can edit. */
router.get('/:id/activity', validate(id('id')), asyncHandler(async (req, res) => {
  await documents.load(req.params.id, req.user._id, 'editor');
  res.json({ activity: await listActivity(req.params.id) });
}));

router.get('/:id/activity.csv', validate(id('id')), asyncHandler(async (req, res) => {
  await documents.load(req.params.id, req.user._id, 'editor');
  res.attachment('activity.csv').type('text/csv').send(await activityCsv(req.params.id));
}));

router.put('/:id/status', validate(id('id'), body('status').isString().isIn(STATUSES).withMessage('Unknown status.')), asyncHandler(async (req, res) => {
  res.json({ document: await documents.setStatus(req.params.id, req.user._id, req.body.status) });
}));

router.get('/:id/comments', validate(id('id')), asyncHandler(async (req, res) => {
  res.json({ comments: await comments.list(req.params.id, req.user._id) });
}));

router.post(
  '/:id/comments',
  validate(
    id('id'),
    body('body').isString().trim().isLength({ min: 1, max: 2000 }).withMessage('Write a comment of up to 2,000 characters.'),
    body('quote').optional().isString().trim().isLength({ max: 200 }).withMessage('Select a shorter piece of text.'),
    body('parent').optional().isMongoId().withMessage('This comment no longer exists.'),
  ),
  asyncHandler(async (req, res) => {
    const { body: text, quote, parent } = req.body;
    res.status(201).json({ comments: await comments.add(req.params.id, req.user._id, { body: text, quote, parent }) });
  }),
);

router.put('/:id/comments/:commentId/resolved', validate(id('id'), id('commentId'), body('resolved').isBoolean({ strict: true })), asyncHandler(async (req, res) => {
  res.json({ comments: await comments.setResolved(req.params.id, req.user._id, req.params.commentId, req.body.resolved) });
}));

router.delete('/:id/comments/:commentId', validate(id('id'), id('commentId')), asyncHandler(async (req, res) => {
  res.json({ comments: await comments.remove(req.params.id, req.user._id, req.params.commentId) });
}));

router.get('/:id/versions', validate(id('id')), asyncHandler(async (req, res) => {
  res.json({ versions: await documents.versions(req.params.id, req.user._id) });
}));

router.get('/:id/versions/:versionId', validate(id('id'), id('versionId')), asyncHandler(async (req, res) => {
  res.json({ version: await documents.version(req.params.id, req.user._id, req.params.versionId) });
}));

router.post('/:id/versions/:versionId/restore', validate(id('id'), id('versionId'), revision()), asyncHandler(async (req, res) => {
  res.json({ document: await documents.restoreVersion(req.params.id, req.user._id, req.params.versionId, req.body.baseRevision) });
}));

module.exports = router;
