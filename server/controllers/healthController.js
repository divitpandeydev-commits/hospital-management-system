// Liveness probe used by deployment platforms and the README health link.
// Reports the database connection state for visibility, but stays HTTP 200
// while the process is up: liveness ("restart me?") and readiness
// ("send me traffic?") are different questions.
const { getDatabaseStatus } = require('../config/db');

function getHealth(req, res) {
  res.status(200).json({
    status: 'ok',
    service: 'hospital-management-server',
    database: getDatabaseStatus(),
    uptimeSeconds: Math.round(process.uptime()),
  });
}
module.exports = { getHealth };
