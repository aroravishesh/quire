const config = require('./config');
const database = require('./config/database');
const app = require('./app');
const { seed } = require('./seeders/seed');

async function start() {
  let local = null;
  if (!config.mongoUri) {
    console.log('MONGODB_URI is not set: starting a local MongoDB (the first run downloads it)...');
    local = await require('./config/localMongo').startLocalMongo();
  }
  await database.connect(local?.uri);
  if (local) await seed();

  const server = app.listen(config.port, () => console.log(`Quire API on http://localhost:${config.port}`));
  const stop = () => server.close(async () => {
    await database.disconnect();
    await local?.stop();
    process.exit(0);
  });
  server.on('error', async (err) => {
    console.error(err.code === 'EADDRINUSE' ? `Port ${config.port} is in use. Set API_PORT (and API_URL for the web app) to another one.` : err);
    await local?.stop();
    process.exit(1);
  });
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

start().catch((err) => {
  console.error('Could not start:', err.message);
  process.exit(1);
});
