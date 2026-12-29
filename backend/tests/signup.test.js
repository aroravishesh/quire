const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { app, createDoc, setup } = require('./helpers');
const Attempt = require('../src/models/Attempt');
const User = require('../src/models/User');

const people = setup();
const signUp = (agent, fields) => agent.post('/api/auth/signup').send({ name: 'Noor Khan', email: 'noor@example.com', password: 'long enough', ...fields });

test('a new person signs up, is signed in, and can sign in again later', async () => {
  const noor = request.agent(app);
  const { user } = (await signUp(noor, { email: ' Noor@Example.com ' }).expect(201)).body;
  assert.deepEqual([user.name, user.email], ['Noor Khan', 'noor@example.com']);
  assert.equal(user.passwordHash, undefined);
  assert.deepEqual((await noor.get('/api/documents').expect(200)).body.documents, []);
  await createDoc(noor, { title: 'Mine' });

  await noor.post('/api/auth/logout').expect(204);
  await noor.get('/api/auth/me').expect(401);
  await noor.post('/api/auth/login').send({ email: 'NOOR@example.com', password: 'long enough' }).expect(200);
  assert.equal((await noor.get('/api/documents')).body.documents[0].title, 'Mine');
  assert.notEqual((await User.findOne({ email: 'noor@example.com' }).select('+passwordHash')).passwordHash, 'long enough');
});

test('one email is one account, even when two requests arrive together', async () => {
  const both = await Promise.all([1, 2].map(() => signUp(request(app), { email: 'twin@example.com' })));
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await signUp(request(app), { email: 'TWIN@example.com' }).expect(409)).body.error.code, 'EMAIL_TAKEN');
});

test('sign-up says what is wrong, and nobody can make themselves a demo account', async () => {
  for (const bad of [{ name: '  ' }, { name: 'x'.repeat(81) }, { email: 'nope' }, { password: 'short' }, { password: 'x'.repeat(73) }, { password: ['a', 'b'] }]) {
    assert.equal((await signUp(request(app), { email: 'bad@example.com', ...bad }).expect(400)).body.error.code, 'VALIDATION');
  }
  await signUp(request(app), { email: 'sly@example.com', demo: true, sessionVersion: 5 }).expect(201);
  assert.equal((await User.findOne({ email: 'sly@example.com' })).demo, false);
});

test('people are only suggested if you know them, but anyone can be invited by email', async () => {
  const ivy = request.agent(app);
  await signUp(ivy, { name: 'Ivy', email: 'ivy@example.com' }).expect(201);
  await signUp(request(app), { name: 'Stranger', email: 'stranger@example.com' }).expect(201);
  const suggested = async (agent) => (await agent.get('/api/auth/people').expect(200)).body.people.map((p) => p.email);
  assert.deepEqual(await suggested(ivy), ['arjun@quire.demo', 'lena@quire.demo', 'maya@quire.demo']);
  assert.ok(!(await suggested(people.maya)).includes('ivy@example.com'));

  const { id } = await createDoc(ivy);
  await ivy.put(`/api/documents/${id}/shares`).send({ email: 'maya@quire.demo', role: 'editor' }).expect(200);
  assert.ok((await suggested(people.maya)).includes('ivy@example.com'));
  await ivy.put(`/api/documents/${id}/shares`).send({ email: 'stranger@example.com', role: 'viewer' }).expect(200);
});

test('a flood of new accounts is stopped', async () => {
  await Attempt.updateOne({ key: 'signup:all' }, { count: 200, until: new Date(Date.now() + 60_000) }, { upsert: true });
  await signUp(request(app), { email: 'late@example.com' }).expect(429);
  await Attempt.deleteOne({ key: 'signup:all' });
});
