// Central environment access with strict validation.
//
// Two modes:
//  - parseEnv(source)                -> lenient: applies defaults and only
//                                       validates the format of values that
//                                       are present. Used when the Express
//                                       app is imported (e.g. by tests),
//                                       where no database or secret is needed.
//  - parseEnv(source, {strict:true}) -> boot mode: MONGO_URI and JWT_SECRET
//                                       are required and placeholder values
//                                       from .env.example are rejected, so
//                                       the server fails fast with one clear,
//                                       aggregated message instead of crashing
//                                       later inside Mongoose or JWT signing.
require('dotenv').config();

const NODE_ENVS = ['development', 'test', 'production'];
const PLACEHOLDER_MARKERS = ['replace', 'change-me', 'changeme', 'your-', 'example'];

class EnvValidationError extends Error {
  constructor(problems) {
    super(
      `Invalid environment configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}\n` +
        'Copy server/.env.example to server/.env and fill in real values.'
    );
    this.name = 'EnvValidationError';
    this.problems = problems;
  }
}

function isPlaceholder(value) {
  const lower = value.toLowerCase();
  return PLACEHOLDER_MARKERS.some((marker) => lower.includes(marker));
}

function parseEnv(source = process.env, { strict = false } = {}) {
  const problems = [];

  const nodeEnv = source.NODE_ENV || 'development';
  if (!NODE_ENVS.includes(nodeEnv)) {
    problems.push(`NODE_ENV must be one of ${NODE_ENVS.join(', ')} (got "${nodeEnv}")`);
  }

  let port = 5000;
  if (source.PORT !== undefined && source.PORT !== '') {
    port = Number(source.PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      problems.push(`PORT must be an integer between 1 and 65535 (got "${source.PORT}")`);
    }
  }

  const mongoUri = (source.MONGO_URI || '').trim();
  if (mongoUri && !/^mongodb(\+srv)?:\/\//.test(mongoUri)) {
    problems.push('MONGO_URI must start with mongodb:// or mongodb+srv://');
  }
  if (strict && !mongoUri) {
    problems.push('MONGO_URI is required');
  }

  const jwtSecret = source.JWT_SECRET || '';
  if (strict) {
    if (!jwtSecret) {
      problems.push('JWT_SECRET is required');
    } else if (isPlaceholder(jwtSecret)) {
      problems.push('JWT_SECRET still contains the .env.example placeholder; set a real secret');
    } else if (jwtSecret.length < 32) {
      problems.push('JWT_SECRET must be at least 32 characters long');
    }
  }

  // Token lifetime: "7d" / "12h" / "30m" / "3600s" / bare seconds.
  // utils/token.js parses the same format for the cookie max-age.
  const jwtExpiresIn = (source.JWT_EXPIRES_IN || '7d').trim();
  if (!/^\d+[smhd]?$/.test(jwtExpiresIn) || Number.parseInt(jwtExpiresIn, 10) <= 0) {
    problems.push(`JWT_EXPIRES_IN must look like 7d, 12h, 30m or 3600s (got "${jwtExpiresIn}")`);
  }

  const clientUrl = source.CLIENT_URL || 'http://localhost:5173';
  try {
    const parsed = new URL(clientUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      problems.push(`CLIENT_URL must be an http(s) URL (got "${clientUrl}")`);
    }
  } catch {
    problems.push(`CLIENT_URL must be a valid URL (got "${clientUrl}")`);
  }

  if (problems.length > 0) throw new EnvValidationError(problems);

  return Object.freeze({ port, nodeEnv, mongoUri, jwtSecret, jwtExpiresIn, clientUrl });
}

// Default (lenient) config used by the app and tests.
const env = parseEnv();

module.exports = { ...env, parseEnv, EnvValidationError };
