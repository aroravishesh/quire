const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createDoc, doc, paragraph, save, setup, shareWith } = require('./helpers');
const Document = require('../src/models/Document');

const people = setup();
const insert = (at, text) => ({ stepType: 'replace', from: at, to: at, slice: { content: [{ type: 'text', text }] } });
const sync = (agent, id, version, steps, clientId = 'client-maya', extra = {}) => agent.post(`/api/documents/${id}/sync`).send({ version, clientId, steps, ...extra });
const textOf = async (agent, id) => (await agent.get(`/api/documents/${id}`).expect(200)).body.document.content.content[0].content[0].text;

async function sharedDoc() {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'editor').expect(200);
  return id;
}

test('operations on the latest revision are saved and passed on', async () => {
  const id = await sharedDoc();
  const mine = (await sync(people.maya, id, 1, [insert(6, '!'), insert(1, '> ')]).expect(200)).body;
  assert.deepEqual([mine.accepted, mine.revision], [true, 3]);
  assert.equal(await textOf(people.maya, id), '> first!');

  const theirs = (await sync(people.arjun, id, 1, [], 'client-arjun').expect(200)).body;
  assert.deepEqual([theirs.accepted, theirs.resync, theirs.changes.length, theirs.changes[0].clientId], [false, false, 1, 'client-maya']);
  assert.equal(theirs.changes[0].steps.length, 2);
});

test('operations on an old revision are not saved, and come back with what was missed', async () => {
  const id = await sharedDoc();
  await sync(people.maya, id, 1, [insert(1, 'M')]).expect(200);
  const late = (await sync(people.arjun, id, 1, [insert(1, 'A')], 'client-arjun').expect(200)).body;
  assert.deepEqual([late.accepted, late.changes.length, late.revision], [false, 1, 2]);
  assert.equal(await textOf(people.maya, id), 'Mfirst');
  assert.equal((await sync(people.arjun, id, 2, [insert(2, 'A')], 'client-arjun').expect(200)).body.accepted, true);
  assert.equal(await textOf(people.maya, id), 'MAfirst');
});

test('sending the same operations twice saves them once', async () => {
  const id = await sharedDoc();
  await sync(people.maya, id, 1, [insert(1, 'x')]).expect(200);
  const again = (await sync(people.maya, id, 1, [insert(1, 'x')]).expect(200)).body;
  assert.deepEqual([again.accepted, again.changes[0].clientId], [false, 'client-maya']);
  assert.equal(await textOf(people.maya, id), 'xfirst');
});

test('a very large paste is confirmed to its sender, and others reload', async () => {
  const id = await sharedDoc();
  const mine = (await sync(people.maya, id, 1, [insert(1, 'x'.repeat(60_000))]).expect(200)).body;
  assert.deepEqual([mine.accepted, mine.resync, mine.changes.length, mine.changes[0].clientId], [true, false, 1, 'client-maya']);
  assert.equal((await sync(people.arjun, id, 1, [], 'client-arjun').expect(200)).body.resync, true);
});

test('many people saving at the same moment: one is saved, none is lost silently', async () => {
  const id = await sharedDoc();
  const replies = await Promise.all(['a', 'b', 'c', 'd', 'e'].map((t) => sync(people.maya, id, 1, [insert(1, t)], `client-${t}-long`)));
  assert.equal(replies.filter((r) => r.body.accepted).length, 1);
  for (const { body } of replies) assert.equal(body.changes.length, 1);
});

test('operations are checked like any other content', async () => {
  const id = await sharedDoc();
  const link = { type: 'link', attrs: { href: 'javascript:alert(1)' } };
  for (const bad of [insert(999, 'x'), { stepType: 'nope' }, { stepType: 'addMark', from: 1, to: 3, mark: link }, { stepType: 'replace', from: 0, to: 7 }]) {
    assert.equal((await sync(people.maya, id, 1, [bad]).expect(400)).body.error.code, 'INVALID_CONTENT');
  }
  assert.equal(await textOf(people.maya, id), 'first');
});

test('permissions and locks apply to operations too', async () => {
  const { id } = await createDoc(people.maya);
  await sync(people.arjun, id, 1, [], 'client-arjun').expect(404);
  await shareWith(people.maya, id, 'arjun', 'commenter').expect(200);
  await sync(people.arjun, id, 1, [], 'client-arjun').expect(200);
  await sync(people.arjun, id, 1, [insert(1, 'x')], 'client-arjun').expect(403);
  await people.maya.put(`/api/documents/${id}/status`).send({ status: 'approved' }).expect(200);
  assert.equal((await sync(people.maya, id, 1, [insert(1, 'x')]).expect(409)).body.error.code, 'APPROVED');
});

test('an editor that is too far behind, or missed a full replacement, is told to reload', async () => {
  const id = await sharedDoc();
  await save(people.maya, id, 1, 'replaced').expect(200);
  assert.equal((await sync(people.arjun, id, 1, [], 'client-arjun').expect(200)).body.resync, true);

  await Document.updateOne({ _id: id }, { revision: 500, recent: [{ from: 498, to: 500, clientId: 'x', steps: [] }] });
  assert.equal((await sync(people.arjun, id, 100, [], 'client-arjun').expect(200)).body.resync, true);
  assert.equal((await sync(people.arjun, id, 900, [], 'client-arjun').expect(200)).body.resync, true);
  assert.equal((await sync(people.arjun, id, 498, [], 'client-arjun').expect(200)).body.resync, false);
});

test('others see where a person is in the text', async () => {
  const id = await sharedDoc();
  await sync(people.maya, id, 1, [], 'client-maya', { cursor: { anchor: 2, head: 5 } }).expect(200);
  const { here } = (await sync(people.arjun, id, 1, [], 'client-arjun').expect(200)).body;
  assert.deepEqual([here[0].name, here[0].cursor], ['Maya Chen', { anchor: 2, head: 5 }]);
  await sync(people.maya, id, 1, [], 'client-maya', { cursor: { anchor: 'x', head: 5 } }).expect(400);
});

test('long lists come in pages, in the order asked for', async () => {
  const { id: owner } = (await people.lena.get('/api/auth/me')).body.user;
  await Document.create(Array.from({ length: 60 }, (_, i) => ({ title: `Page ${String(i).padStart(2, '0')}`, owner, content: doc(paragraph('x')) })));
  const page = async (n) => (await people.lena.get('/api/documents').query({ view: 'owned', q: 'Page ', sort: 'title', page: n }).expect(200)).body;
  const [first, second] = [await page(0), await page(1)];
  assert.deepEqual([first.documents.length, first.more, second.documents.length, second.more], [50, true, 10, false]);
  assert.deepEqual([first.documents[0].title, second.documents.at(-1).title], ['Page 00', 'Page 59']);
});
