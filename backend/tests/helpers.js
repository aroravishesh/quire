process.env.NODE_ENV = 'test';

const { after, before } = require('node:test');
const { startThrowawayMongo } = require('../src/config/localMongo');
const request = require('supertest');
const app = require('../src/app');
const database = require('../src/config/database');
const { DEMO_PASSWORD, seed } = require('../src/seeders/seed');

/** Starts a throwaway database with the demo accounts, and signs all three in. */
function setup() {
  const people = {};
  let mongo;
  before(async () => {
    mongo = await startThrowawayMongo();
    await database.connect(mongo.getUri('test'));
    await seed();
    for (const name of ['maya', 'arjun', 'lena']) {
      people[name] = request.agent(app);
      await people[name].post('/api/auth/login').send({ email: `${name}@quire.demo`, password: DEMO_PASSWORD }).expect(200);
    }
  });
  after(async () => {
    await database.disconnect();
    await mongo.stop();
  });
  return people;
}

const text = (value, marks) => ({ type: 'text', text: value, ...(marks && { marks: marks.map((type) => ({ type })) }) });
const doc = (...content) => ({ type: 'doc', content });
const paragraph = (...content) => ({ type: 'paragraph', content: content.map((c) => (typeof c === 'string' ? text(c) : c)) });

async function createDoc(agent, body = {}) {
  const res = await agent.post('/api/documents').send({ title: 'Test', content: doc(paragraph('first')), ...body }).expect(201);
  return res.body.document;
}

const save = (agent, id, baseRevision, words, extra) =>
  agent.put(`/api/documents/${id}/content`).send({ baseRevision, content: doc(paragraph(words)), ...extra });

const shareWith = (agent, id, name, role) => agent.put(`/api/documents/${id}/shares`).send({ email: `${name}@quire.demo`, role });

module.exports = { app, createDoc, doc, paragraph, save, setup, shareWith, text };
