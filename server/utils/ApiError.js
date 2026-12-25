// Error type carrying an HTTP status, handled by middleware/errorHandler.js.
// `details` optionally lists every validation problem found, so clients can
// show all form errors at once instead of one round trip per field.
class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    if (Array.isArray(details) && details.length > 0) this.details = details;
  }
}
module.exports = ApiError;
