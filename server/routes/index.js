const { Router } = require('express');
const healthRoutes = require('./healthRoutes');

// All API routes mount here under /api (see app.js).
// Coming in Phase 1-3: /auth, /departments, /doctors, /patients, /appointments.
const router = Router();
router.use('/', healthRoutes);
module.exports = router;
