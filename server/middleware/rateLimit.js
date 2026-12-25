const rateLimit = require('express-rate-limit');

// General API limiter for ordinary traffic.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});

// Stricter limiter for credential endpoints (register today; login on
// Day 5): slows credential stuffing and mass account creation without
// affecting normal browsing. 30 attempts per IP per 15 minutes leaves
// generous room for a human fixing form mistakes.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts, please try again later' },
});

module.exports = { apiLimiter, authLimiter };
