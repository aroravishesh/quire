const mongoose = require('mongoose');
const config = require('./index');

let connecting = null;

/** One shared connection; a serverless instance reuses it between requests. */
function connect(uri = config.mongoUri) {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  connecting ??= mongoose
    .connect(uri, { serverSelectionTimeoutMS: 8000 })
    // A failed attempt must not be remembered, or every later request would fail too.
    .finally(() => { connecting = null; });
  return connecting;
}

module.exports = { connect, disconnect: () => mongoose.disconnect(), isConnected: () => mongoose.connection.readyState === 1 };
