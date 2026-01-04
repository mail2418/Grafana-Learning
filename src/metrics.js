/**
 * Prometheus Metrics Configuration
 */
'use strict';

const client = require('prom-client');

// Create a Registry to register the metrics
const register = new client.Registry();

// Add default metrics (CPU, memory, event loop lag, etc.)
client.collectDefaultMetrics({
  register,
  prefix: 'nodejs_',
  gcDurationBuckets: [0.001, 0.01, 0.1, 1, 2, 5],
});

// Custom metrics

// HTTP Request Duration Histogram
const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.001, 0.005, 0.015, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 1, 2, 5],
  registers: [register],
});

// HTTP Request Counter
const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

// HTTP Request In Progress Gauge
const httpRequestsInProgress = new client.Gauge({
  name: 'http_requests_in_progress',
  help: 'Number of HTTP requests currently in progress',
  labelNames: ['method', 'route'],
  registers: [register],
});

// Alpha Vantage API Call Counter
const apiCallsTotal = new client.Counter({
  name: 'alphavantage_api_calls_total',
  help: 'Total number of Alpha Vantage API calls',
  labelNames: ['endpoint', 'status'],
  registers: [register],
});

// Alpha Vantage API Latency
const apiLatency = new client.Histogram({
  name: 'alphavantage_api_latency_seconds',
  help: 'Latency of Alpha Vantage API calls in seconds',
  labelNames: ['endpoint'],
  buckets: [0.1, 0.5, 1, 2, 5, 10],
  registers: [register],
});

// Error Counter
const errorsTotal = new client.Counter({
  name: 'app_errors_total',
  help: 'Total number of application errors',
  labelNames: ['type', 'route'],
  registers: [register],
});

// Middleware to track HTTP metrics
const metricsMiddleware = (req, res, next) => {
  const route = req.route?.path || req.path;
  const method = req.method;

  // Increment in-progress requests
  httpRequestsInProgress.inc({ method, route });

  // Start timer
  const end = httpRequestDuration.startTimer({ method, route });

  // Override res.end to capture metrics
  const originalEnd = res.end;
  res.end = function (...args) {
    const statusCode = res.statusCode;

    // Record duration
    end({ status_code: statusCode });

    // Increment request counter
    httpRequestsTotal.inc({ method, route, status_code: statusCode });

    // Decrement in-progress requests
    httpRequestsInProgress.dec({ method, route });

    // Call original end
    originalEnd.apply(res, args);
  };

  next();
};

module.exports = {
  register,
  httpRequestDuration,
  httpRequestsTotal,
  httpRequestsInProgress,
  apiCallsTotal,
  apiLatency,
  errorsTotal,
  metricsMiddleware,
};
