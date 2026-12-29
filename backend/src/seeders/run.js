/** `npm run seed`: adds the demo accounts and documents to the database in MONGODB_URI. */
const config = require('../config');
const database = require('../config/database');
const { seed } = require('./seed');

(async () => {
  if (!config.mongoUri) throw new Error('Set MONGODB_URI first. (Local development seeds itself.)');
  await database.connect();
  console.log((await seed()) ? 'Demo accounts and documents added.' : 'Demo accounts already exist; nothing changed.');
  await database.disconnect();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
