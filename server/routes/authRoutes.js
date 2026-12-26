// Authentication routes, mounted under /api/auth (see routes/index.js).
// Both endpoints get the stricter auth rate limiter: account creation
// and credential guessing are classic abuse targets, unlike ordinary
// read traffic.
const { Router } = require('express');
const { register, login } = require('../controllers/authController');
const { authLimiter } = require('../middleware/rateLimit');

function createAuthRoutes({
  registerHandler = register,
  loginHandler = login,
  limiter = authLimiter,
} = {}) {
  const router = Router();
  router.post('/register', limiter, registerHandler);
  router.post('/login', limiter, loginHandler);
  return router;
}

module.exports = createAuthRoutes();
module.exports.createAuthRoutes = createAuthRoutes;
