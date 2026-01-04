/**
 * Winston Logger Configuration with Loki Transport
 */
'use strict';

const winston = require('winston');
const LokiTransport = require('winston-loki');

const lokiUrl = process.env.LOKI_URL || 'http://localhost:3100';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: {
    service: 'grafana-demo-app',
    environment: process.env.NODE_ENV || 'development',
  },
  transports: [
    // Console transport for local development
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ level, message, timestamp, ...meta }) => {
          const metaStr = Object.keys(meta).length ? JSON.stringify(meta) : '';
          return `${timestamp} [${level}]: ${message} ${metaStr}`;
        })
      ),
    }),
    // Loki transport for log aggregation
    new LokiTransport({
      host: lokiUrl,
      labels: {
        app: 'grafana-demo-app',
        environment: process.env.NODE_ENV || 'development',
      },
      json: true,
      format: winston.format.json(),
      replaceTimestamp: true,
      onConnectionError: (err) => console.error('Loki connection error:', err),
    }),
  ],
});

// Create child logger with request context
logger.createRequestLogger = (req) => {
  return logger.child({
    requestId: req.headers['x-request-id'] || generateRequestId(),
    method: req.method,
    path: req.path,
    userAgent: req.headers['user-agent'],
    ip: req.ip || req.connection.remoteAddress,
  });
};

function generateRequestId() {
  return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

module.exports = logger;
