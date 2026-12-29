const multer = require('multer');
const config = require('../config');
const ApiError = require('../utils/ApiError');

const notFound = (req, res, next) => next(new ApiError(404, 'NO_ROUTE', 'There is nothing at this address.'));

function toApiError(err) {
  if (err instanceof ApiError) return err;
  if (err instanceof multer.MulterError) {
    return err.code === 'LIMIT_FILE_SIZE'
      ? new ApiError(413, 'FILE_TOO_LARGE', `Files can be up to ${config.maxUploadBytes / 1024 / 1024} MB.`)
      : ApiError.badRequest('Choose one file to import.', 'BAD_UPLOAD');
  }
  if (err.type === 'entity.too.large') return new ApiError(413, 'CONTENT_TOO_LARGE', 'This document is too long to save. Try splitting it into two.');
  if (err.type === 'entity.parse.failed') return ApiError.badRequest('The request was not valid JSON.');
  if (err.status === 400) return ApiError.badRequest('That request does not look right.');
  return null;
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const known = toApiError(err);
  if (!known) console.error(`${req.method} ${req.path}`, err);
  const { status, code, message, details } = known ?? new ApiError(500, 'SERVER_ERROR', 'Something went wrong on our side. Please try again.');
  res.status(status).json({ error: { code, message, details } });
}

module.exports = { errorHandler, notFound };
