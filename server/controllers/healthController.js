// Liveness probe used by deployment platforms and the README health link.
function getHealth(req, res) {
  res.status(200).json({
    status: 'ok',
    service: 'hospital-management-server',
    uptimeSeconds: Math.round(process.uptime()),
  });
}
module.exports = { getHealth };
