const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const apiRoutes = require('./routes');
const { apiLimiter } = require('./middleware/rateLimit');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();

// Behind Render/Vercel proxies in production.
app.set('trust proxy', 1);
app.use(helmet());

// CORS: only the configured frontend origin (plus localhost in development).
const allowedOrigins = new Set([env.clientUrl]);
if (env.nodeEnv !== 'production') {
  allowedOrigins.add('http://localhost:5173');
  allowedOrigins.add('http://127.0.0.1:5173');
}
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '100kb' }));
app.use('/api', apiLimiter, apiRoutes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
