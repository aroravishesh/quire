const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { app, createDoc, save, setup, shareWith } = require('./helpers');

const people = setup();

test('every document route needs a signed-in user', async () => {
  await request(app).get('/api/documents').expect(401);
  await request(app).post('/api/documents').send({}).expect(401);
  await request(app).post('/api/auth/login').send({ email: 'maya@quire.demo', password: 'wrong' }).expect(401);
});

test('a private document looks like it does not exist to everyone else', async () => {
  const { id } = await createDoc(people.maya);
  await people.arjun.get(`/api/documents/${id}`).expect(404);
  await save(people.arjun, id, 1, 'hacked').expect(404);
  await people.arjun.patch(`/api/documents/${id}/title`).send({ title: 'hacked' }).expect(404);
  await people.arjun.delete(`/api/documents/${id}`).expect(404);
  await shareWith(people.arjun, id, 'arjun', 'editor').expect(404);
});

test('a viewer can read but not change, share, delete or see history', async () => {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'viewer').expect(200);

  const read = await people.arjun.get(`/api/documents/${id}`).expect(200);
  assert.equal(read.body.document.role, 'viewer');
  await save(people.arjun, id, 1, 'changed').expect(403);
  await people.arjun.patch(`/api/documents/${id}/title`).send({ title: 'x' }).expect(403);
  await people.arjun.delete(`/api/documents/${id}`).expect(403);
  await people.arjun.get(`/api/documents/${id}/versions`).expect(403);
  await shareWith(people.arjun, id, 'arjun', 'editor').expect(403);
});

test('an editor can save and rename, but not share or delete', async () => {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'editor').expect(200);
  await save(people.arjun, id, 1, 'from Arjun').expect(200);
  await people.arjun.patch(`/api/documents/${id}/title`).send({ title: 'Renamed' }).expect(200);
  await shareWith(people.arjun, id, 'lena', 'viewer').expect(403);
  await people.arjun.delete(`/api/documents/${id}`).expect(403);

  const { body } = await people.maya.get(`/api/documents/${id}`).expect(200);
  assert.equal(body.document.title, 'Renamed');
  assert.equal(body.document.text, undefined);
  assert.equal(body.document.lastEditedBy.name, 'Arjun Rao');
});

test('owned and shared lists are separate, and changing a role does not add a second entry', async () => {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'viewer').expect(200);
  const again = await shareWith(people.maya, id, 'arjun', 'editor').expect(200);
  assert.deepEqual(again.body.document.people.map((p) => p.role), ['editor']);

  const ids = async (agent, view) => (await agent.get(`/api/documents?view=${view}`).expect(200)).body.documents.map((d) => d.id);
  assert.ok((await ids(people.maya, 'owned')).includes(id));
  assert.ok(!(await ids(people.maya, 'shared')).includes(id));
  assert.ok((await ids(people.arjun, 'shared')).includes(id));
  assert.ok(!(await ids(people.arjun, 'owned')).includes(id));
  assert.ok(!(await ids(people.lena, 'all')).includes(id));
});

test('access ends when the owner removes someone, or when they leave', async () => {
  const { id } = await createDoc(people.maya);
  const { body } = await shareWith(people.maya, id, 'arjun', 'editor').expect(200);
  const arjun = body.document.people[0].user.id;
  await shareWith(people.maya, id, 'lena', 'viewer').expect(200);

  await people.lena.delete(`/api/documents/${id}/shares/${arjun}`).expect(403);
  await people.maya.delete(`/api/documents/${id}/shares/${arjun}`).expect(204);
  await people.arjun.get(`/api/documents/${id}`).expect(404);

  const lena = (await people.lena.get('/api/auth/me')).body.user.id;
  await people.lena.delete(`/api/documents/${id}/shares/${lena}`).expect(204);
  await people.lena.get(`/api/documents/${id}`).expect(404);
});

test('sharing explains unknown people, yourself and bad roles', async () => {
  const { id } = await createDoc(people.maya);
  assert.equal((await shareWith(people.maya, id, 'nobody', 'viewer').expect(404)).body.error.code, 'USER_NOT_FOUND');
  assert.equal((await shareWith(people.maya, id, 'maya', 'viewer').expect(400)).body.error.code, 'ALREADY_OWNER');
  await shareWith(people.maya, id, 'arjun', 'owner').expect(400);
});
