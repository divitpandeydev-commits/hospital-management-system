// Centralised error handler: every API error leaves as { error: message },
// plus a `details` array when the error carries one (validation failures).
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  const body = { error: err.message || 'Internal server error' };
  if (Array.isArray(err.details) && err.details.length > 0) {
    body.details = err.details;
  }
  res.status(status).json(body);
}

function notFound(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

module.exports = { errorHandler, notFound };
