// Error type carrying an HTTP status, handled by middleware/errorHandler.js.
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
module.exports = ApiError;
