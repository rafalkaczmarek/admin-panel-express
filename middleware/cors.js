const cors = require('cors');

const DEFAULT_ORIGIN = 'http://localhost:4200';

function corsMiddleware() {
  return cors({
    origin: process.env.CORS_ORIGIN || DEFAULT_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
}

module.exports = corsMiddleware;
