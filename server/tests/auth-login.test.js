const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bcrypt = require('bcryptjs');
const { loginUser, validateLoginInput } = require('../services/authService');
const { createLoginHandler } = require('../controllers/authController');
const { createAuthRoutes } = require('../routes/authRoutes');
const { errorHandler, notFound } = require('../middleware/errorHandler');
const {
  signToken,
  verifyToken,
  authCookieOptions,
  expiresInToMs,
} = require('../utils/token');
const { parseEnv } = require('../config/env');
const realApp = require('../app');

// Test-only secret (>= 32 chars, as production validation requires).
const TEST_SECRET = 'test-only-secret-that-is-long-enough-1234';
const sign = (user) => signToken(user, { secret: TEST_SECRET, expiresIn: '1h' });

// In-memory stand-in for the Mongoose User model. findOne returns a
// query-like object with .select() (the service asks for '+password'
// because the real field is select:false), and documents carry a real
// bcrypt hash + comparePassword, exactly like the schema.
async function makeFakeUserModel() {
  const byEmail = new Map();
  async function addUser({ name, email, password, role = 'patient', isActive = true }) {
    const doc = {
      _id: `fake-${byEmail.size + 1}`,
      name,
      email,
      password: await bcrypt.hash(password, 4), // low rounds: test speed only
      role,
      phone: '',
      isActive,
      lastLoginAt: null,
      saveCount: 0,
      async comparePassword(candidate) {
        if (typeof candidate !== 'string' || !candidate) return false;
        return bcrypt.compare(candidate, this.password);
      },
      async save() {
        this.saveCount += 1;
        return this;
      },
      toJSON() {
        const { password: _pw, saveCount: _sc, ...rest } = this;
        return rest;
      },
    };
    byEmail.set(email, doc);
    return doc;
  }
  return {
    byEmail,
    addUser,
    findOne({ email }) {
      const doc = byEmail.get(email) || null;
      return {
        select() {
          return Promise.resolve(doc);
        },
        then(resolve, reject) {
          return Promise.resolve(doc).then(resolve, reject);
        },
      };
    },
  };
}

function buildTestApp(UserModel) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/auth',
    createAuthRoutes({
      loginHandler: createLoginHandler((input) =>
        loginUser(input, { UserModel, sign })
      ),
      limiter: (req, res, next) => next(),
    })
  );
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

async function listen(app) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

function postJson(base, path, body) {
  return fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

let server;
let base;
let fakeModel;
let patient;

before(async () => {
  fakeModel = await makeFakeUserModel();
  patient = await fakeModel.addUser({
    name: 'Test Patient',
    email: 'patient@example.com',
    password: 'correct horse battery',
  });
  await fakeModel.addUser({
    name: 'Inactive Patient',
    email: 'inactive@example.com',
    password: 'correct horse battery',
    isActive: false,
  });
  ({ server, base } = await listen(buildTestApp(fakeModel)));
});
after(() => server.close());

test('POST /api/auth/login succeeds: 200, JWT in body + httpOnly cookie, no password leaked', async () => {
  const res = await postJson(base, '/api/auth/login', {
    email: '  Patient@Example.COM ',
    password: 'correct horse battery',
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.message, 'Login successful');
  assert.equal(body.user.email, 'patient@example.com');
  assert.equal(body.user.role, 'patient');
  assert.equal('password' in body.user, false);

  // Bearer token: verifiable, carries subject + role, expires.
  const payload = verifyToken(body.token, { secret: TEST_SECRET });
  assert.equal(payload.sub, patient._id);
  assert.equal(payload.role, 'patient');
  assert.ok(payload.exp > payload.iat);

  // Same token as an httpOnly cookie for the browser client.
  const setCookie = res.headers.get('set-cookie') || '';
  assert.ok(setCookie.startsWith(`token=${body.token};`), setCookie);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /Path=\//i);
  assert.match(setCookie, /SameSite=Lax/i); // dev default; prod is None+Secure

  // lastLoginAt stamped and saved exactly once.
  assert.ok(patient.lastLoginAt instanceof Date);
  assert.equal(patient.saveCount, 1);
});

test('wrong password is a generic 401 and sets no cookie', async () => {
  const res = await postJson(base, '/api/auth/login', {
    email: 'patient@example.com',
    password: 'wrong password here',
  });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.error, 'Invalid email or password');
  assert.equal(res.headers.get('set-cookie'), null);
});

test('unknown email returns the identical 401 (no account enumeration)', async () => {
  const res = await postJson(base, '/api/auth/login', {
    email: 'nobody@example.com',
    password: 'correct horse battery',
  });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.error, 'Invalid email or password');
});

test('deactivated account is 403 only after the password checks out', async () => {
  const ok = await postJson(base, '/api/auth/login', {
    email: 'inactive@example.com',
    password: 'correct horse battery',
  });
  assert.equal(ok.status, 403);
  assert.match((await ok.json()).error, /deactivated/);

  const wrong = await postJson(base, '/api/auth/login', {
    email: 'inactive@example.com',
    password: 'wrong password here',
  });
  assert.equal(wrong.status, 401); // status not revealed to a guesser
});

test('missing/invalid fields return 400 with every problem listed', async () => {
  const res = await postJson(base, '/api/auth/login', { email: 'not-an-email' });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, 'Validation failed');
  assert.equal(body.details.length, 2); // email + password
});

test('validateLoginInput rejects non-object bodies', () => {
  for (const bad of [null, undefined, 'string', 42, []]) {
    assert.throws(() => validateLoginInput(bad), (err) => err.status === 400);
  }
});

test('tampered and expired tokens fail verification', () => {
  const token = sign({ _id: 'fake-1', role: 'patient' });
  const [head, payload, signature] = token.split('.');
  const forgedPayload = Buffer.from(
    JSON.stringify({ sub: 'fake-1', role: 'admin', iss: 'hospital-management-system' })
  ).toString('base64url');
  assert.throws(() => verifyToken(`${head}.${forgedPayload}.${signature}`, { secret: TEST_SECRET }));
  assert.throws(() => verifyToken(token, { secret: 'a-different-secret-that-is-long-enough' }));

  const expired = signToken(
    { _id: 'fake-1', role: 'patient' },
    { secret: TEST_SECRET, expiresIn: -10 }
  );
  assert.throws(() => verifyToken(expired, { secret: TEST_SECRET }), /expired/i);
});

test('cookie options: production is Secure + SameSite=None, lifetime parsed', () => {
  const prod = authCookieOptions({ nodeEnv: 'production', expiresIn: '7d' });
  assert.deepEqual(prod, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  assert.equal(expiresInToMs('12h'), 12 * 60 * 60 * 1000);
  assert.equal(expiresInToMs('30m'), 30 * 60 * 1000);
  assert.equal(expiresInToMs('3600'), 3600 * 1000);
  assert.equal(expiresInToMs('soon'), null);
  assert.equal(expiresInToMs('0d'), null);
});

test('JWT_EXPIRES_IN env: default 7d, bad values rejected at parse time', () => {
  assert.equal(parseEnv({}).jwtExpiresIn, '7d');
  assert.equal(parseEnv({ JWT_EXPIRES_IN: '12h' }).jwtExpiresIn, '12h');
  assert.throws(() => parseEnv({ JWT_EXPIRES_IN: 'forever' }), /JWT_EXPIRES_IN/);
  assert.throws(() => parseEnv({ JWT_EXPIRES_IN: '0d' }), /JWT_EXPIRES_IN/);
});

test('real app mounts the route: invalid payload is 400 before any DB access', async () => {
  const { server: realServer, base: realBase } = await listen(realApp);
  try {
    const res = await postJson(realBase, '/api/auth/login', { email: 'bad' });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'Validation failed');
  } finally {
    realServer.close();
  }
});
