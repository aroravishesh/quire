const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createDoc, save, setup, shareWith } = require('./helpers');

const people = setup();
const comment = (agent, id, body, extra) => agent.post(`/api/documents/${id}/comments`).send({ body, ...extra });
const inbox = async (agent, id) => (await agent.get('/api/auth/notifications').expect(200)).body.notifications.filter((n) => n.document.id === id);
const idOf = async (agent) => (await agent.get('/api/auth/me')).body.user.id;

test('a commenter can comment but not edit; a viewer can only read comments', async () => {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'commenter').expect(200);
  await shareWith(people.maya, id, 'lena', 'viewer').expect(200);

  await save(people.arjun, id, 1, 'x').expect(403);
  const { comments } = (await comment(people.arjun, id, 'Why?', { quote: 'first' }).expect(201)).body;
  assert.deepEqual([comments[0].body, comments[0].quote, comments[0].author.name], ['Why?', 'first', 'Arjun Rao']);
  await comment(people.lena, id, 'me too').expect(403);
  assert.equal((await people.lena.get(`/api/documents/${id}/comments`).expect(200)).body.comments.length, 1);
  await comment(people.arjun, id, '   ').expect(400);
});

test('replies, resolving and deleting follow the rules', async () => {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'commenter').expect(200);
  await shareWith(people.maya, id, 'lena', 'commenter').expect(200);
  const root = (await comment(people.arjun, id, 'Question').expect(201)).body.comments[0].id;
  let { comments } = (await comment(people.maya, id, 'Answer', { parent: root }).expect(201)).body;
  assert.deepEqual(comments[0].replies.map((r) => r.body), ['Answer']);

  comments = (await people.lena.put(`/api/documents/${id}/comments/${root}/resolved`).send({ resolved: true }).expect(200)).body.comments;
  assert.equal(comments[0].resolvedBy.name, 'Lena Fischer');

  await people.lena.delete(`/api/documents/${id}/comments/${root}`).expect(403);
  assert.deepEqual((await people.maya.delete(`/api/documents/${id}/comments/${root}`).expect(200)).body.comments, []);
});

test('a comment cannot be reached through another document', async () => {
  const mine = await createDoc(people.arjun);
  const theirs = await createDoc(people.maya);
  const root = (await comment(people.maya, theirs.id, 'private').expect(201)).body.comments[0].id;
  await people.arjun.delete(`/api/documents/${mine.id}/comments/${root}`).expect(404);
  await comment(people.arjun, mine.id, 'reply', { parent: root }).expect(404);
  await people.arjun.get(`/api/documents/${theirs.id}/comments`).expect(404);
});

test('people are told about shares and comments, not about their own, and not after losing access', async () => {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'commenter').expect(200);
  await comment(people.arjun, id, 'Hello').expect(201);
  assert.deepEqual((await inbox(people.arjun, id)).map((n) => n.type), ['shared']);
  assert.deepEqual((await inbox(people.maya, id)).map((n) => [n.type, n.detail, n.read]), [['commented', 'Hello', false]]);
  await people.maya.post('/api/auth/notifications/read').expect(204);
  assert.equal((await inbox(people.maya, id))[0].read, true);

  await people.maya.delete(`/api/documents/${id}/shares/${await idOf(people.arjun)}`).expect(204);
  assert.deepEqual(await inbox(people.arjun, id), []);
});

test('the activity log records who did what, once per editing session, for editors only', async () => {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'viewer').expect(200);
  await people.arjun.get(`/api/documents/${id}/activity`).expect(403);
  await shareWith(people.maya, id, 'arjun', 'editor').expect(200);
  await save(people.arjun, id, 1, 'a').expect(200);
  await save(people.arjun, id, 2, 'b').expect(200);
  const { activity } = (await people.arjun.get(`/api/documents/${id}/activity`).expect(200)).body;
  assert.deepEqual(activity.map((a) => [a.actor.name, a.type, a.detail]), [
    ['Arjun Rao', 'edited', ''], ['Maya Chen', 'role_changed', 'editor'], ['Maya Chen', 'shared', 'viewer'], ['Maya Chen', 'created', ''],
  ]);
});

test('ownership moves to someone with access, and the old owner stays as an editor', async () => {
  const { id } = await createDoc(people.maya);
  const arjun = await idOf(people.arjun);
  const give = (agent) => agent.put(`/api/documents/${id}/owner`).send({ userId: arjun });
  await give(people.maya).expect(400);
  await shareWith(people.maya, id, 'arjun', 'editor').expect(200);
  await give(people.arjun).expect(403);
  assert.equal((await give(people.maya).expect(200)).body.document.role, 'editor');
  await people.maya.delete(`/api/documents/${id}`).expect(403);
  await people.arjun.delete(`/api/documents/${id}`).expect(204);
});

test('an open document shows who else is there', async () => {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'viewer').expect(200);
  const checkIn = async (agent) => (await agent.post(`/api/documents/${id}/sync`).send({ version: 1, clientId: 'test-client' }).expect(200)).body;
  const first = await checkIn(people.maya);
  assert.deepEqual(first.here, []);
  assert.deepEqual((await checkIn(people.arjun)).here.map((p) => p.name), ['Maya Chen']);
  await comment(people.maya, id, 'note').expect(201);
  assert.notEqual((await checkIn(people.maya)).comments, first.comments);
  await people.lena.post(`/api/documents/${id}/sync`).send({ version: 1, clientId: 'test-client' }).expect(404);
});

test('stars are personal, and a copy is private to whoever made it', async () => {
  const { id } = await createDoc(people.maya, { title: 'Original' });
  await shareWith(people.maya, id, 'arjun', 'viewer').expect(200);
  await people.arjun.put(`/api/documents/${id}/star`).send({ starred: true }).expect(204);
  const starred = async (agent) => (await agent.get('/api/documents?view=starred').expect(200)).body.documents.map((d) => d.id);
  assert.ok((await starred(people.arjun)).includes(id));
  assert.ok(!(await starred(people.maya)).includes(id));

  const copy = (await people.arjun.post(`/api/documents/${id}/copy`).expect(201)).body.document;
  assert.deepEqual([copy.title, copy.role, copy.people], ['Copy of Original', 'owner', []]);
  await people.maya.get(`/api/documents/${copy.id}`).expect(404);
  const numbers = (await people.arjun.get('/api/documents/overview').expect(200)).body;
  assert.ok(numbers.owned >= 1 && numbers.starred >= 1);
});
