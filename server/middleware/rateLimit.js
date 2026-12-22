const rateLimit = require('express-rate-limit');

// General API limiter; stricter auth limiter is added with auth routes (Day 4-6).
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});

module.exports = { apiLimiter };
