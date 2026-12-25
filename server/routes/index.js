const { Router } = require('express');
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');

// All API routes mount here under /api (see app.js).
// Coming in Phase 2-3: /departments, /doctors, /patients, /appointments.
const router = Router();
router.use('/', healthRoutes);
router.use('/auth', authRoutes);
module.exports = router;
