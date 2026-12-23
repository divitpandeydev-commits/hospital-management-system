const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app');

let server;
let base;
before(async () => {
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('GET /api/health returns 200 ok', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.service, 'hospital-management-server');
  // Tests never connect to MongoDB, so liveness still reports 200 with the
  // database state shown as disconnected.
  assert.equal(body.database, 'disconnected');
});

test('unknown route returns 404 with error shape', async () => {
  const res = await fetch(`${base}/api/does-not-exist`);
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.match(body.error, /Route not found/);
});

test('security headers are present (helmet)', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.ok(res.headers.get('x-content-type-options'));
});
