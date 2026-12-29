const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { app, createDoc, save, setup, shareWith } = require('./helpers');
const Document = require('../src/models/Document');
const User = require('../src/models/User');
const { DEMO_PASSWORD } = require('../src/seeders/seed');

const people = setup();
const setStatus = (agent, id, status) => agent.put(`/api/documents/${id}/status`).send({ status });
const inDays = (n) => new Date(Date.now() + n * 86400_000).toISOString();

test('approved documents are locked until the owner reopens them', async () => {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'editor').expect(200);
  await shareWith(people.maya, id, 'lena', 'commenter').expect(200);

  await setStatus(people.lena, id, 'review').expect(403);
  await setStatus(people.arjun, id, 'review').expect(200);
  await setStatus(people.arjun, id, 'approved').expect(403);
  await setStatus(people.maya, id, 'approved').expect(200);

  for (const agent of [people.maya, people.arjun]) {
    assert.equal((await save(agent, id, 1, 'late change').expect(409)).body.error.code, 'APPROVED');
    await agent.patch(`/api/documents/${id}/title`).send({ title: 'late' }).expect(409);
  }
  await people.lena.post(`/api/documents/${id}/comments`).send({ body: 'still allowed' }).expect(201);

  await setStatus(people.arjun, id, 'draft').expect(403);
  await setStatus(people.maya, id, 'draft').expect(200);
  await save(people.arjun, id, 1, 'now it works').expect(200);

  const notices = (await people.arjun.get('/api/auth/notifications')).body.notifications.filter((n) => n.document.id === id);
  assert.ok(notices.some((n) => n.type === 'status_changed' && n.detail === 'approved'));
});

test('access stops by itself on its end date, everywhere', async () => {
  const { id } = await createDoc(people.maya);
  const share = (expiresAt) => people.maya.put(`/api/documents/${id}/shares`).send({ email: 'arjun@quire.demo', role: 'editor', expiresAt });
  await share(inDays(-1)).expect(400);
  await share('soon').expect(400);
  await share(inDays(2)).expect(200);
  await people.arjun.get(`/api/documents/${id}`).expect(200);

  // Changing the role alone keeps the end date.
  const { people: list } = (await shareWith(people.maya, id, 'arjun', 'editor').expect(200)).body.document;
  assert.ok(list[0].expiresAt);

  await Document.updateOne({ _id: id }, { 'shares.0.expiresAt': new Date(Date.now() - 1000) });
  await people.arjun.get(`/api/documents/${id}`).expect(404);
  await save(people.arjun, id, 1, 'x').expect(404);
  await people.arjun.get(`/api/documents/${id}/comments`).expect(404);
  const shared = (await people.arjun.get('/api/documents?view=shared')).body.documents;
  assert.ok(!shared.some((d) => d.id === id));
  assert.equal((await people.maya.get(`/api/documents/${id}`)).body.document.people[0].expired, true);

  await share(null).expect(200);
  await people.arjun.get(`/api/documents/${id}`).expect(200);
});

test('the activity log downloads as a spreadsheet that cannot run formulas', async () => {
  const { id } = await createDoc(people.maya);
  await people.maya.patch(`/api/documents/${id}/title`).send({ title: '=HYPERLINK("http://x")' }).expect(200);
  await shareWith(people.maya, id, 'lena', 'viewer').expect(200);
  await people.lena.get(`/api/documents/${id}/activity.csv`).expect(403);
  const { text } = await people.maya.get(`/api/documents/${id}/activity.csv`).expect(200).expect('Content-Type', /text\/csv/);
  assert.match(text, /"maya@quire.demo","renamed","","'=HYPERLINK\(""http:\/\/x""\)"/);
  assert.match(text, /"shared","lena@quire.demo","viewer"/);
});

test('signing out everywhere ends sessions on other devices', async () => {
  const signIn = async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: 'lena@quire.demo', password: DEMO_PASSWORD }).expect(200);
    return agent;
  };
  const [laptop, phone] = [await signIn(), await signIn()];
  await laptop.post('/api/auth/logout-everywhere').expect(204);
  await phone.get('/api/auth/me').expect(401);
  await (await signIn()).get('/api/auth/me').expect(200);
});

test('choosing a role for someone whose access ended gives it back', async () => {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'viewer').expect(200);
  await Document.updateOne({ _id: id }, { 'shares.0.expiresAt': new Date(Date.now() - 1000) });
  await people.arjun.get(`/api/documents/${id}`).expect(404);
  await shareWith(people.maya, id, 'arjun', 'editor').expect(200);
  await people.arjun.get(`/api/documents/${id}`).expect(200);
});

test('handing over a document does not undo someone leaving at the same moment', async () => {
  await people.lena.post('/api/auth/login').send({ email: 'lena@quire.demo', password: DEMO_PASSWORD }).expect(200);
  const [arjun, lena] = await Promise.all([people.arjun, people.lena].map(async (a) => (await a.get('/api/auth/me')).body.user.id));
  for (let i = 0; i < 15; i++) {
    const { id } = await createDoc(people.maya);
    await shareWith(people.maya, id, 'arjun', 'editor').expect(200);
    await shareWith(people.maya, id, 'lena', 'editor').expect(200);
    await Promise.all([
      people.maya.put(`/api/documents/${id}/owner`).send({ userId: arjun }).expect(200),
      people.lena.delete(`/api/documents/${id}/shares/${lena}`).expect(204),
    ]);
    await people.lena.get(`/api/documents/${id}`).expect(404);
  }
});

test('a role or status must be a plain word', async () => {
  const { id } = await createDoc(people.maya);
  await setStatus(people.maya, id, ['approved']).expect(400);
  await shareWith(people.maya, id, 'arjun', ['editor']).expect(400);
});

test('repeated wrong passwords lock an ordinary account for a while, but never a demo account', async () => {
  const { passwordHash } = await User.findOne({ email: 'lena@quire.demo' }).select('+passwordHash');
  await User.create({ name: 'Real Person', email: 'real@quire.demo', passwordHash });
  const tryAs = (email, password) => request(app).post('/api/auth/login').send({ email, password });
  for (let i = 0; i < 20; i++) await Promise.all(['real', 'maya'].map((n) => tryAs(`${n}@quire.demo`, 'wrong').expect(401)));
  await tryAs('real@quire.demo', DEMO_PASSWORD).expect(429);
  await tryAs('maya@quire.demo', DEMO_PASSWORD).expect(200);
});
