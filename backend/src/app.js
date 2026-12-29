const cookieParser = require('cookie-parser');
const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config');
const database = require('./config/database');
const ApiError = require('./utils/ApiError');
const { errorHandler, notFound } = require('./middlewares/errors');

const app = express();

// The browser only talks to the web app, which proxies /api here.
app.set('trust proxy', 1);
app.use(helmet());
if (config.env !== 'test') app.use(morgan(config.isProduction ? 'combined' : 'dev'));
app.use(express.json({ limit: '3mb' }));
app.use(cookieParser());

app.use('/api', async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  // Already connected on a normal server. A serverless instance connects on its first request.
  try {
    await database.connect();
    next();
  } catch (err) {
    console.error('Database connection failed:', err.message);
    next(new ApiError(503, 'NO_DATABASE', 'We cannot reach the database right now. Please try again shortly.'));
  }
});
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/documents', require('./routes/documents'));
app.use(notFound);
app.use(errorHandler);

module.exports = app;
