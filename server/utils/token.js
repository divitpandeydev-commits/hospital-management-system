// JWT issuing/verification for authentication.
//
// The same token is delivered two ways at login (see authController):
//  - an httpOnly cookie for the browser client, so page JavaScript (and
//    therefore any XSS payload) cannot read it;
//  - in the response body for bearer-token clients (API tools, a future
//    mobile app), which send it back as `Authorization: Bearer <token>`.
// The Day 6 auth middleware will accept either.
//
// Tokens are HS256 only: the algorithm is pinned on both sign and verify
// so a token can never talk the verifier into `none` or a different
// algorithm. The payload carries only the user id (`sub`) and role —
// no email/name, which would go stale and leak into logs.
const jwt = require('jsonwebtoken');
const env = require('../config/env');

const AUTH_COOKIE_NAME = 'token';
const ISSUER = 'hospital-management-system';

// "7d" / "12h" / "30m" / "3600s" / bare seconds -> milliseconds.
// Returns null for anything else so env validation can reject it.
function expiresInToMs(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value * 1000 : null;
  }
  if (typeof value !== 'string') return null;
  const match = /^(\d+)([smhd])?$/.exec(value.trim());
  if (!match) return null;
  const amount = Number(match[1]);
  if (amount <= 0) return null;
  const unitMs = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2] || 's'];
  return amount * unitMs;
}

function resolveSecret(secret) {
  const resolved = secret || env.jwtSecret;
  if (!resolved || resolved.length < 32) {
    // Boot validation normally guarantees this; reaching here means the
    // app was imported without a configured secret. Fail loudly rather
    // than signing tokens anyone could forge.
    throw new Error('JWT_SECRET is not configured (must be at least 32 characters)');
  }
  return resolved;
}

function signToken(user, { secret, expiresIn = env.jwtExpiresIn } = {}) {
  const id = user && (user._id || user.id);
  if (!id) throw new TypeError('signToken requires a user with an id');
  return jwt.sign({ role: user.role }, resolveSecret(secret), {
    algorithm: 'HS256',
    subject: String(id),
    issuer: ISSUER,
    expiresIn,
  });
}

function verifyToken(token, { secret } = {}) {
  return jwt.verify(token, resolveSecret(secret), {
    algorithms: ['HS256'],
    issuer: ISSUER,
  });
}

// Cookie attributes for the auth cookie. In production the client
// (Vercel) and API (Render) are different sites, so the cookie needs
// SameSite=None + Secure to be sent at all; in development both run on
// localhost, where Lax works and Secure would break plain-http dev.
function authCookieOptions({ nodeEnv = env.nodeEnv, expiresIn = env.jwtExpiresIn } = {}) {
  const production = nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: production,
    sameSite: production ? 'none' : 'lax',
    path: '/',
    maxAge: expiresInToMs(expiresIn),
  };
}

module.exports = {
  AUTH_COOKIE_NAME,
  signToken,
  verifyToken,
  authCookieOptions,
  expiresInToMs,
};
