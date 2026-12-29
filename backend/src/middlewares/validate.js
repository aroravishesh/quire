const { validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');

/** Runs express-validator chains and answers with the first problem in plain words. */
module.exports = (...chains) => [
  ...chains,
  (req, res, next) => {
    const [first] = validationResult(req).array({ onlyFirstError: true });
    next(first ? ApiError.badRequest(first.msg, 'VALIDATION', { field: first.path }) : undefined);
  },
];
