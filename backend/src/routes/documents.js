const { Router } = require('express');
const { body, param, query } = require('express-validator');
const multer = require('multer');
const config = require('../config');
const { requireUser } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { ROLES } = require('../models/Document');
const documents = require('../services/documentService');
const { convertFile } = require('../services/importService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadBytes, files: 1 }, defParamCharset: 'utf8' }).single('file');

const id = (name) => param(name).isMongoId().withMessage('That link does not look right.');
const title = () => body('title').isString().isLength({ max: 200 }).withMessage('Titles can be up to 200 characters.');
const revision = () => body('baseRevision').isInt({ min: 1 }).withMessage('The save is missing its starting revision.').toInt();

router.use(requireUser);

router.get(
  '/',
  validate(
    query('view').optional().isIn(['all', 'owned', 'shared', 'trash']).withMessage('Unknown list.'),
    query('q').optional().isString().trim().isLength({ max: 100 }).withMessage('Search for up to 100 characters.'),
  ),
  asyncHandler(async (req, res) => res.json({ documents: await documents.list(req.user._id, { view: req.query.view, q: req.query.q }) })),
);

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

/** Cheap check the editor polls to notice other people's saves and access changes. */
router.get('/:id/status', validate(id('id')), asyncHandler(async (req, res) => {
  res.json(await documents.status(req.params.id, req.user._id));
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
    body('role').isIn(ROLES).withMessage('Choose "Can view" or "Can edit".'),
  ),
  asyncHandler(async (req, res) => res.json({ document: await documents.share(req.params.id, req.user._id, req.body) })),
);

router.delete('/:id/shares/:userId', validate(id('id'), id('userId')), asyncHandler(async (req, res) => {
  await documents.unshare(req.params.id, req.user._id, req.params.userId);
  res.status(204).end();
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
