/** An error that is safe to show to the person who made the request. */
class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message, code = 'BAD_REQUEST', details) { return new ApiError(400, code, message, details); }
  static unauthorized(message = 'Please sign in to continue.') { return new ApiError(401, 'UNAUTHORIZED', message); }
  static forbidden(message) { return new ApiError(403, 'FORBIDDEN', message); }
  static notFound(message = 'This document does not exist, or you do not have access to it.') { return new ApiError(404, 'NOT_FOUND', message); }
}

module.exports = ApiError;
