const { test } = require('node:test');
const assert = require('node:assert/strict');
const { connectDB, disconnectDB, getDatabaseStatus } = require('../config/db');

const URI = 'mongodb://user:secretpass@127.0.0.1:27017/hospital_management';
const silentLogger = { log() {}, warn() {}, error() {} };
const noSleep = async () => {};

// Minimal fake Mongoose: records calls, fails a configurable number of
// times before "connecting", and mirrors readyState transitions.
function fakeMongoose({ failuresBeforeSuccess = 0 } = {}) {
  const calls = { connect: 0, disconnect: 0 };
  const impl = {
    connection: { readyState: 0, host: '127.0.0.1', name: 'hospital_management', on() {} },
    async connect() {
      calls.connect += 1;
      if (calls.connect <= failuresBeforeSuccess) {
        throw new Error(`connect ECONNREFUSED for ${URI}`);
      }
      impl.connection.readyState = 1;
      return impl;
    },
    async disconnect() {
      calls.disconnect += 1;
      impl.connection.readyState = 0;
    },
  };
  return { impl, calls };
}

test('connectDB connects and reports connected status', async () => {
  const { impl, calls } = fakeMongoose();
  await connectDB({ uri: URI, mongooseImpl: impl, logger: silentLogger, sleep: noSleep });
  assert.equal(calls.connect, 1);
  assert.equal(getDatabaseStatus(impl), 'connected');
});

test('connectDB retries with backoff until the database is up', async () => {
  const { impl, calls } = fakeMongoose({ failuresBeforeSuccess: 2 });
  const delays = [];
  await connectDB({
    uri: URI,
    mongooseImpl: impl,
    maxAttempts: 5,
    retryDelayMs: 100,
    logger: silentLogger,
    sleep: async (ms) => delays.push(ms),
  });
  assert.equal(calls.connect, 3);
  assert.deepEqual(delays, [100, 200]); // exponential backoff
});

test('connectDB gives up after maxAttempts and never leaks the URI', async () => {
  const { impl, calls } = fakeMongoose({ failuresBeforeSuccess: 99 });
  await assert.rejects(
    connectDB({
      uri: URI,
      mongooseImpl: impl,
      maxAttempts: 3,
      logger: silentLogger,
      sleep: noSleep,
    }),
    (err) => {
      assert.match(err.message, /after 3 attempt/);
      assert.ok(!err.message.includes('secretpass'), 'error must not contain credentials');
      return true;
    }
  );
  assert.equal(calls.connect, 3);
});

test('connectDB is a no-op when already connected', async () => {
  const { impl, calls } = fakeMongoose();
  impl.connection.readyState = 1;
  await connectDB({ uri: URI, mongooseImpl: impl, logger: silentLogger, sleep: noSleep });
  assert.equal(calls.connect, 0);
});

test('connectDB requires a URI', async () => {
  const { impl } = fakeMongoose();
  await assert.rejects(connectDB({ uri: '', mongooseImpl: impl }), /MONGO_URI/);
});

test('disconnectDB closes the connection and is safe when already closed', async () => {
  const { impl, calls } = fakeMongoose();
  await connectDB({ uri: URI, mongooseImpl: impl, logger: silentLogger, sleep: noSleep });
  await disconnectDB({ mongooseImpl: impl, logger: silentLogger });
  assert.equal(calls.disconnect, 1);
  assert.equal(getDatabaseStatus(impl), 'disconnected');
  await disconnectDB({ mongooseImpl: impl, logger: silentLogger });
  assert.equal(calls.disconnect, 1); // second call: no-op
});

test('getDatabaseStatus maps every readyState', () => {
  const { impl } = fakeMongoose();
  const expected = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  expected.forEach((status, readyState) => {
    impl.connection.readyState = readyState;
    assert.equal(getDatabaseStatus(impl), status);
  });
});
