const app = require('./app');
const env = require('./config/env');

// Database connection is wired on Day 2 (config/db.js); Day 1 proves the HTTP layer.
const server = app.listen(env.port, () => {
  console.log(`Hospital Management API listening on port ${env.port} (${env.nodeEnv})`);
});

process.on('SIGTERM', () => server.close(() => process.exit(0)));
