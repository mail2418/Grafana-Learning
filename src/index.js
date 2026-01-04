/**
 * Main Application Entry Point
 * Node.js Express server with full observability instrumentation
 */
'use strict';

// Load environment variables first
require('dotenv').config();

// Initialize tracing before other imports
require('./tracing');

const express = require('express');
const axios = require('axios');
const logger = require('./logger');
const {
  register,
  metricsMiddleware,
  apiCallsTotal,
  apiLatency,
  errorsTotal,
} = require('./metrics');

const app = express();
const PORT = process.env.PORT || 3000;
const ALPHA_VANTAGE_API_KEY = process.env.ALPHA_VANTAGE_API_KEY;
const ALPHA_VANTAGE_BASE_URL = 'https://www.alphavantage.co/query';

// In-memory cache for API responses (to respect rate limits)
const cache = new Map();
const CACHE_TTL = 60000; // 1 minute cache

// Middleware
app.use(express.json());
app.use(metricsMiddleware);

// Request logging middleware
app.use((req, res, next) => {
  const requestLogger = logger.createRequestLogger(req);
  req.logger = requestLogger;
  
  const startTime = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    requestLogger.info('Request completed', {
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      contentLength: res.get('content-length'),
    });
  });
  
  requestLogger.info('Request received');
  next();
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
  });
});

// Prometheus metrics endpoint
app.get('/metrics', async (req, res) => {
  try {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  } catch (error) {
    req.logger.error('Error generating metrics', { error: error.message });
    errorsTotal.inc({ type: 'metrics_error', route: '/metrics' });
    res.status(500).end(error.message);
  }
});

// Get stock quote
app.get('/api/stock/:symbol', async (req, res) => {
  const { symbol } = req.params;
  const cacheKey = `quote_${symbol}`;
  
  try {
    // Check cache first
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      req.logger.info('Returning cached stock data', { symbol, source: 'cache' });
      return res.json({ ...cached.data, source: 'cache' });
    }
    
    req.logger.info('Fetching stock data from Alpha Vantage', { symbol });
    
    const endTimer = apiLatency.startTimer({ endpoint: 'GLOBAL_QUOTE' });
    
    const response = await axios.get(ALPHA_VANTAGE_BASE_URL, {
      params: {
        function: 'GLOBAL_QUOTE',
        symbol: symbol.toUpperCase(),
        apikey: ALPHA_VANTAGE_API_KEY,
      },
    });
    
    endTimer();
    apiCallsTotal.inc({ endpoint: 'GLOBAL_QUOTE', status: 'success' });
    
    const quoteData = response.data['Global Quote'];
    
    if (!quoteData || Object.keys(quoteData).length === 0) {
      req.logger.warn('No data found for symbol', { symbol });
      return res.status(404).json({
        error: 'Symbol not found',
        symbol,
        message: 'No data available for this symbol. It may be invalid or delisted.',
      });
    }
    
    const formattedData = {
      symbol: quoteData['01. symbol'],
      open: parseFloat(quoteData['02. open']),
      high: parseFloat(quoteData['03. high']),
      low: parseFloat(quoteData['04. low']),
      price: parseFloat(quoteData['05. price']),
      volume: parseInt(quoteData['06. volume']),
      latestTradingDay: quoteData['07. latest trading day'],
      previousClose: parseFloat(quoteData['08. previous close']),
      change: parseFloat(quoteData['09. change']),
      changePercent: quoteData['10. change percent'],
      timestamp: new Date().toISOString(),
    };
    
    // Update cache
    cache.set(cacheKey, { data: formattedData, timestamp: Date.now() });
    
    req.logger.info('Stock data fetched successfully', { symbol, price: formattedData.price });
    res.json({ ...formattedData, source: 'api' });
    
  } catch (error) {
    apiCallsTotal.inc({ endpoint: 'GLOBAL_QUOTE', status: 'error' });
    errorsTotal.inc({ type: 'api_error', route: '/api/stock/:symbol' });
    req.logger.error('Error fetching stock data', { symbol, error: error.message });
    
    res.status(500).json({
      error: 'Failed to fetch stock data',
      message: error.message,
    });
  }
});

// Get intraday data
app.get('/api/stock/:symbol/intraday', async (req, res) => {
  const { symbol } = req.params;
  const interval = req.query.interval || '5min';
  const cacheKey = `intraday_${symbol}_${interval}`;
  
  try {
    // Check cache first
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      req.logger.info('Returning cached intraday data', { symbol, interval, source: 'cache' });
      return res.json({ ...cached.data, source: 'cache' });
    }
    
    req.logger.info('Fetching intraday data from Alpha Vantage', { symbol, interval });
    
    const endTimer = apiLatency.startTimer({ endpoint: 'TIME_SERIES_INTRADAY' });
    
    const response = await axios.get(ALPHA_VANTAGE_BASE_URL, {
      params: {
        function: 'TIME_SERIES_INTRADAY',
        symbol: symbol.toUpperCase(),
        interval,
        apikey: ALPHA_VANTAGE_API_KEY,
      },
    });
    
    endTimer();
    apiCallsTotal.inc({ endpoint: 'TIME_SERIES_INTRADAY', status: 'success' });
    
    const timeSeriesKey = `Time Series (${interval})`;
    const timeSeries = response.data[timeSeriesKey];
    
    if (!timeSeries) {
      req.logger.warn('No intraday data found', { symbol, interval });
      return res.status(404).json({
        error: 'No intraday data available',
        symbol,
        interval,
      });
    }
    
    // Get latest 10 data points
    const dataPoints = Object.entries(timeSeries)
      .slice(0, 10)
      .map(([timestamp, values]) => ({
        timestamp,
        open: parseFloat(values['1. open']),
        high: parseFloat(values['2. high']),
        low: parseFloat(values['3. low']),
        close: parseFloat(values['4. close']),
        volume: parseInt(values['5. volume']),
      }));
    
    const formattedData = {
      symbol: symbol.toUpperCase(),
      interval,
      dataPoints,
      fetchedAt: new Date().toISOString(),
    };
    
    // Update cache
    cache.set(cacheKey, { data: formattedData, timestamp: Date.now() });
    
    req.logger.info('Intraday data fetched successfully', { symbol, interval, points: dataPoints.length });
    res.json({ ...formattedData, source: 'api' });
    
  } catch (error) {
    apiCallsTotal.inc({ endpoint: 'TIME_SERIES_INTRADAY', status: 'error' });
    errorsTotal.inc({ type: 'api_error', route: '/api/stock/:symbol/intraday' });
    req.logger.error('Error fetching intraday data', { symbol, interval, error: error.message });
    
    res.status(500).json({
      error: 'Failed to fetch intraday data',
      message: error.message,
    });
  }
});

// Search symbols
app.get('/api/search', async (req, res) => {
  const { keywords } = req.query;
  
  if (!keywords) {
    return res.status(400).json({ error: 'Keywords parameter is required' });
  }
  
  const cacheKey = `search_${keywords}`;
  
  try {
    // Check cache first
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      req.logger.info('Returning cached search results', { keywords, source: 'cache' });
      return res.json({ ...cached.data, source: 'cache' });
    }
    
    req.logger.info('Searching symbols', { keywords });
    
    const endTimer = apiLatency.startTimer({ endpoint: 'SYMBOL_SEARCH' });
    
    const response = await axios.get(ALPHA_VANTAGE_BASE_URL, {
      params: {
        function: 'SYMBOL_SEARCH',
        keywords,
        apikey: ALPHA_VANTAGE_API_KEY,
      },
    });
    
    endTimer();
    apiCallsTotal.inc({ endpoint: 'SYMBOL_SEARCH', status: 'success' });
    
    const matches = response.data.bestMatches || [];
    
    const formattedData = {
      keywords,
      results: matches.map(match => ({
        symbol: match['1. symbol'],
        name: match['2. name'],
        type: match['3. type'],
        region: match['4. region'],
        currency: match['8. currency'],
      })),
      fetchedAt: new Date().toISOString(),
    };
    
    // Update cache
    cache.set(cacheKey, { data: formattedData, timestamp: Date.now() });
    
    req.logger.info('Search completed', { keywords, resultsCount: formattedData.results.length });
    res.json({ ...formattedData, source: 'api' });
    
  } catch (error) {
    apiCallsTotal.inc({ endpoint: 'SYMBOL_SEARCH', status: 'error' });
    errorsTotal.inc({ type: 'api_error', route: '/api/search' });
    req.logger.error('Error searching symbols', { keywords, error: error.message });
    
    res.status(500).json({
      error: 'Failed to search symbols',
      message: error.message,
    });
  }
});

// Demo endpoint to generate various responses for testing
app.get('/api/demo/:type', (req, res) => {
  const { type } = req.params;
  
  switch (type) {
    case 'slow':
      // Simulate slow response
      setTimeout(() => {
        req.logger.info('Slow response completed');
        res.json({ message: 'This was a slow response', delay: '2000ms' });
      }, 2000);
      break;
      
    case 'error':
      // Simulate error
      errorsTotal.inc({ type: 'simulated_error', route: '/api/demo/error' });
      req.logger.error('Simulated error occurred');
      res.status(500).json({ error: 'Simulated error for testing' });
      break;
      
    case 'random':
      // Random response time between 100-500ms
      const delay = Math.floor(Math.random() * 400) + 100;
      setTimeout(() => {
        req.logger.info('Random delay response', { delay: `${delay}ms` });
        res.json({ message: 'Random delay response', delay: `${delay}ms` });
      }, delay);
      break;
      
    default:
      res.json({ message: 'Demo endpoint', type, timestamp: new Date().toISOString() });
  }
});

// 404 handler
app.use((req, res) => {
  req.logger.warn('Route not found', { path: req.path });
  res.status(404).json({ error: 'Not Found', path: req.path });
});

// Error handler
app.use((err, req, res, next) => {
  errorsTotal.inc({ type: 'unhandled_error', route: req.path });
  req.logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal Server Error', message: err.message });
});

// Start server
app.listen(PORT, () => {
  logger.info(`🚀 Server started`, {
    port: PORT,
    environment: process.env.NODE_ENV || 'development',
    endpoints: [
      'GET /api/health',
      'GET /api/stock/:symbol',
      'GET /api/stock/:symbol/intraday',
      'GET /api/search?keywords=',
      'GET /api/demo/:type',
      'GET /metrics',
    ],
  });
});

module.exports = app;
