const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { registerUser, validateRegisterInput } = require('../services/authService');
const { createRegisterHandler } = require('../controllers/authController');
const { createAuthRoutes } = require('../routes/authRoutes');
const { errorHandler, notFound } = require('../middleware/errorHandler');
const realApp = require('../app');

// In-memory stand-in for the Mongoose User model: same findOne/create
// surface the service uses, and a toJSON that strips the password exactly
// like the real schema, so response-shape assertions stay honest.
function makeFakeUserModel({ failCreateWith } = {}) {
  const byEmail = new Map();
  return {
    byEmail,
    async findOne({ email }) {
      return byEmail.get(email) || null;
    },
    async create(fields) {
      if (failCreateWith) throw failCreateWith;
      const doc = {
        _id: `fake-${byEmail.size + 1}`,
        ...fields,
        isActive: true,
        toJSON() {
          const { password, ...rest } = this;
          return rest;
        },
      };
      byEmail.set(fields.email, doc);
      return doc;
    },
  };
}

function buildTestApp(UserModel) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/auth',
    createAuthRoutes({
      registerHandler: createRegisterHandler((input) =>
        registerUser(input, { UserModel })
      ),
      limiter: (req, res, next) => next(), // rate limiting tested by config, not here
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

const VALID = {
  name: '  Test Patient  ',
  email: '  Patient@Example.COM ',
  password: 'correct horse battery',
  phone: '+91 98765-43210',
};

let server;
let base;
let fakeModel;

before(async () => {
  fakeModel = makeFakeUserModel();
  ({ server, base } = await listen(buildTestApp(fakeModel)));
});
after(() => server.close());

test('POST /api/auth/register creates a patient account (201, normalised, no password leaked)', async () => {
  const res = await postJson(base, '/api/auth/register', VALID);
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.match(body.message, /Registration successful/);
  assert.equal(body.user.name, 'Test Patient');
  assert.equal(body.user.email, 'patient@example.com');
  assert.equal(body.user.role, 'patient');
  assert.equal(body.user.phone, '+91 98765-43210');
  assert.equal('password' in body.user, false);
  // The plain password reaches the model (which bcrypt-hashes on save);
  // it is never echoed back to the client.
  assert.equal(fakeModel.byEmail.get('patient@example.com').password, VALID.password);
});

test('duplicate email is rejected with 409 (case-insensitive)', async () => {
  const res = await postJson(base, '/api/auth/register', {
    ...VALID,
    email: 'PATIENT@example.com',
  });
  assert.equal(res.status, 409);
  const body = await res.json();
  assert.match(body.error, /already exists/);
});

test('invalid input returns 400 with every problem listed at once', async () => {
  const res = await postJson(base, '/api/auth/register', {
    name: 'X',
    email: 'not-an-email',
    password: 'short',
    phone: 'call-me-maybe',
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, 'Validation failed');
  assert.equal(body.details.length, 4);
  assert.ok(body.details.some((d) => /Name/.test(d)));
  assert.ok(body.details.some((d) => /Email/.test(d)));
  assert.ok(body.details.some((d) => /Password/.test(d)));
  assert.ok(body.details.some((d) => /Phone/.test(d)));
});

test('missing fields return 400, not 500', async () => {
  const res = await postJson(base, '/api/auth/register', {});
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.details.length, 3); // name, email, password
});

test('public registration cannot claim a staff role (no self-made admins)', async () => {
  for (const role of ['admin', 'doctor', 'receptionist']) {
    const res = await postJson(base, '/api/auth/register', {
      name: 'Sneaky User',
      email: `${role}@example.com`,
      password: 'correct horse battery',
      role,
    });
    assert.equal(res.status, 400, `role=${role}`);
    const body = await res.json();
    assert.ok(body.details.some((d) => /patient accounts only/.test(d)));
    assert.equal(fakeModel.byEmail.has(`${role}@example.com`), false);
  }
});

test('explicit role "patient" and omitted phone are accepted', async () => {
  const res = await postJson(base, '/api/auth/register', {
    name: 'Second Patient',
    email: 'second@example.com',
    password: 'correct horse battery',
    role: 'patient',
  });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.user.role, 'patient');
  assert.equal(body.user.phone, '');
});

test('unique-index race (duplicate key 11000) also maps to 409', async () => {
  const raceModel = makeFakeUserModel({
    failCreateWith: Object.assign(new Error('E11000 duplicate key'), { code: 11000 }),
  });
  await assert.rejects(
    registerUser(
      { name: 'Race User', email: 'race@example.com', password: 'correct horse battery' },
      { UserModel: raceModel }
    ),
    (err) => err.status === 409
  );
});

test('validateRegisterInput rejects non-object bodies', () => {
  for (const bad of [null, undefined, 'string', 42, []]) {
    assert.throws(
      () => validateRegisterInput(bad),
      (err) => err.status === 400
    );
  }
});

test('real app mounts the route: invalid payload is 400 before any DB access', async () => {
  const { server: realServer, base: realBase } = await listen(realApp);
  try {
    const res = await postJson(realBase, '/api/auth/register', { email: 'bad' });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error, 'Validation failed');
  } finally {
    realServer.close();
  }
});
