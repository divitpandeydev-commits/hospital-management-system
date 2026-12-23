const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseEnv, EnvValidationError } = require('../config/env');

const VALID = {
  PORT: '5000',
  NODE_ENV: 'production',
  MONGO_URI: 'mongodb+srv://user:pass@cluster.example.net/hospital',
  JWT_SECRET: 'a-real-secret-that-is-long-enough-1234',
  CLIENT_URL: 'https://hospital.example.com',
};

test('strict parse accepts a complete valid environment', () => {
  const env = parseEnv(VALID, { strict: true });
  assert.equal(env.port, 5000);
  assert.equal(env.nodeEnv, 'production');
  assert.equal(env.mongoUri, VALID.MONGO_URI);
  assert.equal(env.clientUrl, VALID.CLIENT_URL);
});

test('lenient parse applies defaults when nothing is set', () => {
  const env = parseEnv({});
  assert.equal(env.port, 5000);
  assert.equal(env.nodeEnv, 'development');
  assert.equal(env.mongoUri, '');
  assert.equal(env.clientUrl, 'http://localhost:5173');
});

test('strict parse reports every missing required var at once', () => {
  assert.throws(
    () => parseEnv({}, { strict: true }),
    (err) => {
      assert.ok(err instanceof EnvValidationError);
      assert.match(err.message, /MONGO_URI is required/);
      assert.match(err.message, /JWT_SECRET is required/);
      assert.equal(err.problems.length, 2);
      return true;
    }
  );
});

test('strict parse rejects the .env.example JWT placeholder', () => {
  assert.throws(
    () => parseEnv({ ...VALID, JWT_SECRET: 'replace-with-a-long-random-secret' }, { strict: true }),
    /placeholder/
  );
});

test('strict parse rejects a too-short JWT secret', () => {
  assert.throws(() => parseEnv({ ...VALID, JWT_SECRET: 'short' }, { strict: true }), /at least 32/);
});

test('invalid PORT, NODE_ENV, MONGO_URI and CLIENT_URL are all reported', () => {
  assert.throws(
    () =>
      parseEnv(
        {
          PORT: '99999',
          NODE_ENV: 'staging',
          MONGO_URI: 'postgres://db',
          JWT_SECRET: VALID.JWT_SECRET,
          CLIENT_URL: 'not a url',
        },
        { strict: true }
      ),
    (err) => {
      assert.ok(err instanceof EnvValidationError);
      assert.equal(err.problems.length, 4);
      return true;
    }
  );
});
