const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true });

const env = process.env.NODE_ENV || 'development';
const isProduction = env === 'production';

function required(name, devFallback) {
  const value = process.env[name];
  if (value) return value;
  if (isProduction) throw new Error(`${name} must be set in production`);
  return devFallback;
}

module.exports = {
  env,
  isProduction,
  // Hosts set PORT. In development that name may belong to the web app, so the API has its own.
  port: Number(isProduction ? process.env.PORT : process.env.API_PORT) || 4100,
  /** Undefined in development means "start a local mongod" (see localMongo.js). */
  mongoUri: required('MONGODB_URI', undefined),
  jwtSecret: required('JWT_SECRET', 'dev-only-secret-not-for-production'),
  sessionDays: 7,
  // Serverless hosts often reject request bodies over 4.5 MB, so the limits stay under that.
  maxUploadBytes: 4 * 1024 * 1024,
  maxContentBytes: 2 * 1024 * 1024,
};
