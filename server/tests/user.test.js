const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { User, ROLES, hashPassword } = require('../models/User');

// Run the schema's pre('save') hooks without a database connection, so the
// hashing hook is tested exactly as Mongoose will invoke it on save.
function runPreSaveHooks(doc) {
  return new Promise((resolve, reject) => {
    User.schema.s.hooks.execPre('save', doc, [doc], (err) =>
      err ? reject(err) : resolve()
    );
  });
}

const PLAIN_PASSWORD = 'correct horse battery staple';
let savedUser;

before(async () => {
  savedUser = new User({
    name: 'Test Doctor',
    email: 'doctor@example.com',
    password: PLAIN_PASSWORD,
    role: 'doctor',
  });
  await savedUser.validate();
  await runPreSaveHooks(savedUser);
});

test('roles are exactly admin, doctor, receptionist, patient', () => {
  assert.deepEqual([...ROLES], ['admin', 'doctor', 'receptionist', 'patient']);
  assert.ok(Object.isFrozen(ROLES));
});

test('defaults: role patient, active, email normalised to lowercase', () => {
  const user = new User({
    name: 'Test Patient',
    email: '  Patient@Example.COM ',
    password: PLAIN_PASSWORD,
  });
  assert.equal(user.role, 'patient');
  assert.equal(user.isActive, true);
  assert.equal(user.email, 'patient@example.com');
  assert.equal(user.lastLoginAt, null);
});

test('invalid role is rejected', async () => {
  const user = new User({
    name: 'Test User',
    email: 'user@example.com',
    password: PLAIN_PASSWORD,
    role: 'superuser',
  });
  await assert.rejects(user.validate(), /Role must be one of/);
});

test('invalid email, short password and missing name are rejected', async () => {
  const badEmail = new User({
    name: 'Test User',
    email: 'not-an-email',
    password: PLAIN_PASSWORD,
  });
  await assert.rejects(badEmail.validate(), /valid email address/);

  const shortPassword = new User({
    name: 'Test User',
    email: 'user@example.com',
    password: 'short',
  });
  await assert.rejects(shortPassword.validate(), /at least 8 characters/);

  const noName = new User({ email: 'user@example.com', password: PLAIN_PASSWORD });
  await assert.rejects(noName.validate(), /Name is required/);
});

test('pre-save hook bcrypt-hashes the password (hash != plain)', () => {
  assert.notEqual(savedUser.password, PLAIN_PASSWORD);
  assert.match(savedUser.password, /^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/);
  assert.equal(savedUser.password.length, 60);
});

test('comparePassword accepts the right password and rejects a wrong one', async () => {
  assert.equal(await savedUser.comparePassword(PLAIN_PASSWORD), true);
  assert.equal(await savedUser.comparePassword('wrong password entirely'), false);
});

test('running the hook again does not double-hash', async () => {
  const firstHash = savedUser.password;
  await runPreSaveHooks(savedUser);
  assert.equal(savedUser.password, firstHash);
  assert.equal(await savedUser.comparePassword(PLAIN_PASSWORD), true);
});

test('comparePassword returns false for empty/non-string/missing password', async () => {
  assert.equal(await savedUser.comparePassword(''), false);
  assert.equal(await savedUser.comparePassword(undefined), false);
  assert.equal(await savedUser.comparePassword(12345678), false);

  // A user loaded without the select:false password field.
  const withoutPassword = new User({ name: 'No Pass', email: 'nopass@example.com' });
  withoutPassword.password = undefined;
  assert.equal(await withoutPassword.comparePassword(PLAIN_PASSWORD), false);
});

test('toJSON never exposes the password hash', () => {
  const json = savedUser.toJSON();
  assert.equal('password' in json, false);
  assert.equal('__v' in json, false);
  assert.equal(json.email, 'doctor@example.com');
  assert.equal(json.role, 'doctor');
});

test('hashPassword rejects empty/non-string input and is idempotent', async () => {
  await assert.rejects(hashPassword(''), TypeError);
  await assert.rejects(hashPassword(undefined), TypeError);
  assert.equal(await hashPassword(savedUser.password), savedUser.password);
});
