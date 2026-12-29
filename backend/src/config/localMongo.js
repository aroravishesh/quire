const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '../../.data');

// One place for the MongoDB program, so tests and development share a single download.
process.env.MONGOMS_DOWNLOAD_DIR ??= path.join(DATA, 'bin');
process.env.MONGOMS_VERSION ??= '8.3.16';

/** A real MongoDB that lives in memory and disappears afterwards. For tests. */
function startThrowawayMongo() {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  return MongoMemoryServer.create();
}

/**
 * Runs the app without installing MongoDB: a real mongod whose
 * files live in backend/.data/db, so documents survive a restart.
 */
async function startLocalMongo() {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const dbPath = path.join(DATA, 'db');
  fs.mkdirSync(dbPath, { recursive: true });
  const server = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger', dbName: 'quire' } });
  return { uri: server.getUri('quire'), stop: () => server.stop({ doCleanup: false }) };
}

module.exports = { startLocalMongo, startThrowawayMongo };
