// MongoDB connection management (Mongoose).
//
// Responsibilities:
//  - connect with bounded retries and exponential backoff, so a database
//    that is still starting (local Docker, Atlas failover) does not crash
//    the API on the first attempt;
//  - never log the connection string (it can contain credentials) — only
//    the host and database name once connected;
//  - expose a plain status string for the health endpoint;
//  - disconnect cleanly on shutdown.
//
// The Mongoose implementation, logger and sleep function are injectable so
// the retry logic is unit-testable without a real database.
const mongoose = require('mongoose');

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Track which connection objects already have event listeners attached,
// so reconnects do not stack duplicate handlers.
const instrumented = new WeakSet();

function attachConnectionListeners(connection, logger) {
  if (!connection || typeof connection.on !== 'function') return;
  if (instrumented.has(connection)) return;
  instrumented.add(connection);
  connection.on('error', (err) => logger.error(`MongoDB connection error: ${err.message}`));
  connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  connection.on('reconnected', () => logger.log('MongoDB reconnected'));
}

function getDatabaseStatus(mongooseImpl = mongoose) {
  return READY_STATES[mongooseImpl.connection.readyState] || 'unknown';
}

// Mongoose/driver error messages can echo the connection string; strip it
// before the message reaches logs or an error response.
function sanitise(message, uri) {
  if (!message) return 'unknown error';
  return uri ? message.split(uri).join('<redacted-uri>') : message;
}

let inFlightConnect = null;

async function connectDB({
  uri,
  mongooseImpl = mongoose,
  maxAttempts = 5,
  retryDelayMs = 2000,
  maxRetryDelayMs = 30000,
  logger = console,
  sleep = defaultSleep,
} = {}) {
  if (!uri) throw new Error('connectDB requires a MongoDB URI (set MONGO_URI)');
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new Error('maxAttempts must be a positive integer');
  }

  // Already connected (or a connect is under way): reuse it instead of
  // opening a second connection pool.
  if (mongooseImpl.connection.readyState === 1) return mongooseImpl.connection;
  if (inFlightConnect) return inFlightConnect;

  attachConnectionListeners(mongooseImpl.connection, logger);

  inFlightConnect = (async () => {
    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await mongooseImpl.connect(uri, {
          serverSelectionTimeoutMS: 5000,
        });
        const { host, name } = mongooseImpl.connection;
        logger.log(`MongoDB connected${host ? ` to ${host}` : ''}${name ? `/${name}` : ''}`);
        return mongooseImpl.connection;
      } catch (err) {
        lastError = err;
        const reason = sanitise(err.message, uri);
        if (attempt === maxAttempts) break;
        const delay = Math.min(retryDelayMs * 2 ** (attempt - 1), maxRetryDelayMs);
        logger.warn(
          `MongoDB connection attempt ${attempt}/${maxAttempts} failed (${reason}); retrying in ${delay}ms`
        );
        await sleep(delay);
      }
    }
    throw new Error(
      `Failed to connect to MongoDB after ${maxAttempts} attempt(s): ${sanitise(lastError && lastError.message, uri)}`,
      { cause: lastError }
    );
  })();

  try {
    return await inFlightConnect;
  } finally {
    inFlightConnect = null;
  }
}

async function disconnectDB({ mongooseImpl = mongoose, logger = console } = {}) {
  if (mongooseImpl.connection.readyState === 0) return;
  await mongooseImpl.disconnect();
  logger.log('MongoDB connection closed');
}

module.exports = { connectDB, disconnectDB, getDatabaseStatus };
