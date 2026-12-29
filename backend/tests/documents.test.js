const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createDoc, doc, paragraph, save, setup, shareWith, text } = require('./helpers');

const people = setup();
const open = async (agent, id) => (await agent.get(`/api/documents/${id}`).expect(200)).body.document;

test('formatting survives saving and reopening', async () => {
  const content = doc(
    { type: 'heading', attrs: { level: 2 }, content: [text('Plan')] },
    paragraph(text('bold', ['bold']), ' ', text('both', ['italic', 'underline'])),
    { type: 'bulletList', content: [{ type: 'listItem', content: [paragraph('one')] }] },
  );
  const { id } = await createDoc(people.maya);
  await people.maya.put(`/api/documents/${id}/content`).send({ baseRevision: 1, content }).expect(200);
  assert.deepEqual((await open(people.maya, id)).content, content);
});

test('content the editor could not have written is rejected', async () => {
  const { id } = await createDoc(people.maya);
  const link = (href) => doc(paragraph({ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href } }] }));
  const send = (content) => people.maya.put(`/api/documents/${id}/content`).send({ baseRevision: 1, content });

  for (const bad of [null, 'text', { type: 'paragraph' }, doc({ type: 'script' }), doc(text('loose')), link('javascript:alert(1)'), doc({ type: 'heading', attrs: { level: 9 } }), doc({ type: 'paragraph', attrs: { textAlign: 'left;color:red' } })]) {
    assert.equal((await send(bad).expect(400)).body.error.code, 'INVALID_CONTENT');
  }
  await send(link('https://example.com')).expect(200);
});

test('a save from an old revision is refused, and nothing is lost', async () => {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'editor').expect(200);
  await save(people.arjun, id, 1, 'from Arjun').expect(200);

  const conflict = await save(people.maya, id, 1, 'from Maya').expect(409);
  assert.equal(conflict.body.error.code, 'REVISION_CONFLICT');
  assert.equal(conflict.body.error.details.revision, 2);
  assert.equal(conflict.body.error.details.editedBy.name, 'Arjun Rao');
  assert.deepEqual((await open(people.maya, id)).content, doc(paragraph('from Arjun')));

  // Choosing "keep mine" writes over it, but Arjun's text stays in the history.
  await save(people.maya, id, 2, 'from Maya', { overwrite: true }).expect(200);
  const { versions } = (await people.maya.get(`/api/documents/${id}/versions`).expect(200)).body;
  assert.ok(versions.some((v) => v.excerpt === 'from Arjun'));
});

test('two saves at the same moment: exactly one wins', async () => {
  const { id } = await createDoc(people.maya);
  const results = await Promise.all(['a', 'b', 'c', 'd'].map((t) => save(people.maya, id, 1, t)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409, 409]);
});

test('restoring a version brings the text back and keeps what it replaced', async () => {
  const { id } = await createDoc(people.maya);
  await save(people.maya, id, 1, 'second').expect(200);
  const list = async () => (await people.maya.get(`/api/documents/${id}/versions`).expect(200)).body.versions;
  const [first] = await list();
  assert.equal(first.excerpt, 'first');

  const { document } = (await people.maya.post(`/api/documents/${id}/versions/${first.id}/restore`).send({ baseRevision: 2 }).expect(200)).body;
  assert.deepEqual(document.content, doc(paragraph('first')));
  assert.ok((await list()).some((v) => v.excerpt === 'second'));
});

test('trash hides a document from everyone it was shared with until it is restored', async () => {
  const { id } = await createDoc(people.maya);
  await shareWith(people.maya, id, 'arjun', 'editor').expect(200);
  await people.maya.delete(`/api/documents/${id}/permanent`).expect(400);
  await people.maya.delete(`/api/documents/${id}`).expect(204);

  await people.arjun.get(`/api/documents/${id}`).expect(404);
  assert.equal((await save(people.maya, id, 1, 'x').expect(409)).body.error.code, 'IN_TRASH');

  await people.maya.post(`/api/documents/${id}/restore`).expect(200);
  await people.arjun.get(`/api/documents/${id}`).expect(200);

  await people.maya.delete(`/api/documents/${id}`).expect(204);
  await people.maya.delete(`/api/documents/${id}/permanent`).expect(204);
  await people.maya.get(`/api/documents/${id}`).expect(404);
});

test('search treats what was typed as text, not as a pattern', async () => {
  const { id } = await createDoc(people.maya, { title: 'Budget (2027)' });
  const search = async (q) => (await people.maya.get('/api/documents').query({ q }).expect(200)).body.documents.map((d) => d.id);
  assert.deepEqual(await search('(2027'), [id]);
  assert.deepEqual(await search('.*nothing'), []);
});

test('bad ids and long titles get a clear 400', async () => {
  await people.maya.get('/api/documents/nope').expect(400);
  await people.maya.post('/api/documents').send({ title: 'x'.repeat(201) }).expect(400);
});

test('links keep only their address, and extreme nesting is refused', async () => {
  const { id } = await createDoc(people.maya);
  const href = 'https://example.com';
  const styled = doc(paragraph({ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href, class: 'fixed inset-0', target: { a: 1 } } }] }));
  await people.maya.put(`/api/documents/${id}/content`).send({ baseRevision: 1, content: styled }).expect(200);
  assert.deepEqual((await open(people.maya, id)).content.content[0].content[0].marks, [{ type: 'link', attrs: { href } }]);

  let deep = paragraph('x');
  for (let i = 0; i < 95; i++) deep = { type: 'blockquote', content: [deep] };
  await people.maya.put(`/api/documents/${id}/content`).send({ baseRevision: 2, content: doc(deep) }).expect(400);
});
