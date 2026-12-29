const cookieParser = require('cookie-parser');
const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config');
const database = require('./config/database');
const { errorHandler, notFound } = require('./middlewares/errors');

const app = express();

// The browser only talks to the web app, which proxies /api here.
app.set('trust proxy', 1);
app.use(helmet());
if (config.env !== 'test') app.use(morgan(config.isProduction ? 'combined' : 'dev'));
app.use(express.json({ limit: '3mb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => {
  const ok = database.isConnected();
  res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'no database' });
});
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/api/auth', require('./routes/auth'));
app.use('/api/documents', require('./routes/documents'));
app.use(notFound);
app.use(errorHandler);

module.exports = app;
