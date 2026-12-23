// Process entry point: validate env strictly, connect to MongoDB, then
// start listening. Any failure here exits non-zero with a clear message
// instead of serving traffic without a database.
const app = require('./app');
const { parseEnv } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');

async function start() {
  const env = parseEnv(process.env, { strict: true });
  await connectDB({ uri: env.mongoUri });

  const server = app.listen(env.port, () => {
    console.log(`Hospital Management API listening on port ${env.port} (${env.nodeEnv})`);
  });

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received; shutting down gracefully`);
    // Stop accepting new requests, then close the database pool. A hard
    // timeout guarantees the process still exits if a request hangs.
    const forceExit = setTimeout(() => process.exit(1), 10000);
    forceExit.unref();
    server.close(async () => {
      try {
        await disconnectDB();
        process.exit(0);
      } catch (err) {
        console.error(`Error during shutdown: ${err.message}`);
        process.exit(1);
      }
    });
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  return server;
}

if (require.main === module) {
  start().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

module.exports = { start };
