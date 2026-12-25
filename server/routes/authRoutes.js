// Authentication routes, mounted under /api/auth (see routes/index.js).
// Registration gets the stricter auth rate limiter: account creation is a
// classic abuse target, unlike ordinary read traffic.
const { Router } = require('express');
const { register } = require('../controllers/authController');
const { authLimiter } = require('../middleware/rateLimit');

function createAuthRoutes({ registerHandler = register, limiter = authLimiter } = {}) {
  const router = Router();
  router.post('/register', limiter, registerHandler);
  return router;
}

module.exports = createAuthRoutes();
module.exports.createAuthRoutes = createAuthRoutes;
