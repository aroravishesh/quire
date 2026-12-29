const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');
const JSZip = require('jszip');
const { setup } = require('./helpers');

const people = setup();
const upload = (name, data, route = 'import') => people.maya.post(`/api/documents/${route}`).attach('file', Buffer.from(data), name);

/** A real, minimal Word file. */
function docx(body) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

test('markdown becomes a formatted document named after the file', async () => {
  const { body } = await upload('Résumé notes.md', '# Title\n\nSome **bold** text\n\n1. one\n2. two\n\n#### Deep').expect(201);
  const { title, content, importedFrom, role } = body.document;
  assert.deepEqual([title, importedFrom, role], ['Résumé notes', 'Résumé notes.md', 'owner']);
  assert.deepEqual(content.content.map((n) => n.type), ['heading', 'paragraph', 'orderedList', 'heading']);
  assert.equal(content.content[3].attrs.level, 3);
  assert.deepEqual(content.content[1].content[1], { type: 'text', text: 'bold', marks: [{ type: 'bold' }] });
});

test('markdown checklists stay checklists', async () => {
  const { body } = await upload('todo.md', '- [x] done\n- [ ] not yet').expect(201);
  const [list] = body.document.content.content;
  assert.equal(list.type, 'taskList');
  assert.deepEqual(list.content.map((i) => [i.attrs.checked, i.content[0].content[0].text.trim()]), [[true, 'done'], [false, 'not yet']]);
});

test('plain text keeps its paragraphs, and HTML in it stays text', async () => {
  const { body } = await upload('a.txt', 'one\ntwo\n\n<b>three</b>').expect(201);
  const [first, second] = body.document.content.content;
  assert.deepEqual(first.content.map((n) => n.type), ['text', 'hardBreak', 'text']);
  assert.equal(second.content[0].text, '<b>three</b>');
});

test('Word files keep bold and underline', async () => {
  const file = await docx('<w:p><w:r><w:t xml:space="preserve">plain </w:t></w:r><w:r><w:rPr><w:b/><w:u w:val="single"/></w:rPr><w:t>strong</w:t></w:r></w:p>');
  const { body } = await upload('Brief.docx', file).expect(201);
  const strong = body.document.content.content[0].content[1];
  assert.equal(strong.text, 'strong');
  assert.deepEqual(strong.marks.map((m) => m.type).sort(), ['bold', 'underline']);
});

test('what an import cannot keep is reported, and scripts never get through', async () => {
  const { body } = await upload('x.md', '![pic](a.png)\n\n<script>alert(1)</script>\n\n[bad](javascript:alert(1))\n\n| a |\n|---|\n| b |').expect(201);
  assert.deepEqual(body.warnings, ['1 image was left out']);
  assert.equal(body.document.content.content.at(-1).type, 'table');
  assert.ok(!JSON.stringify(body.document.content).includes('javascript:'));
  assert.ok(!JSON.stringify(body.document.content).includes('"script"'));
});

test('links that cannot work outside the file become plain text', async () => {
  const { body } = await upload('x.md', '[relative](./other.md) and [ok](https://example.com)').expect(201);
  const [paragraph] = body.document.content.content;
  assert.equal(paragraph.content[0].text, 'relative and ');
  assert.equal(paragraph.content[1].marks[0].attrs.href, 'https://example.com');
});

test('convert returns content without creating a document', async () => {
  const count = async () => (await people.maya.get('/api/documents')).body.documents.length;
  const before = await count();
  const { body } = await upload('a.md', '- item', 'convert').expect(200);
  assert.equal(body.content.content[0].type, 'bulletList');
  assert.equal(await count(), before);
});

test('files that cannot be imported say why', async () => {
  const code = async (name, data, status) => (await upload(name, data).expect(status)).body.error.code;
  assert.equal(await code('a.pdf', 'x', 400), 'UNSUPPORTED_FILE');
  assert.equal(await code('a.txt', '', 400), 'EMPTY_FILE');
  assert.equal(await code('a.docx', 'not a zip', 400), 'UNREADABLE_FILE');
  assert.equal(await code('a.txt', [0xff, 0xfe, 0x00], 400), 'UNREADABLE_FILE');
  assert.equal(await code('a.txt', Buffer.alloc(4 * 1024 * 1024 + 1, 'a'), 413), 'FILE_TOO_LARGE');
  await people.maya.post('/api/documents/import').expect(400);
});

test('files built to overload the server are refused quickly', async () => {
  const paragraph = '<w:p><w:r><w:t>a</w:t></w:r></w:p>';
  const bomb = await docx(paragraph.repeat(200_000));
  assert.ok(bomb.length < 200_000);
  const started = Date.now();
  for (const [name, data] of [['bomb.docx', bomb], ['many.txt', 'a\n\n'.repeat(300_000)]]) {
    assert.equal((await upload(name, data).expect(413)).body.error.code, 'CONTENT_TOO_LARGE');
  }
  await upload('open-tags.md', `<div>\n${'<img '.repeat(40_000)}`);
  await upload('quotes.md', '>'.repeat(20_000)).expect(400);
  assert.ok(Date.now() - started < 8000, `took ${Date.now() - started} ms`);
});

test('a broken upload gets a clear 400', async () => {
  await people.maya.post('/api/documents/import').set('Content-Type', 'multipart/form-data').send('x').expect(400);
  await people.maya.post('/api/documents/import').set('Content-Type', 'multipart/form-data; boundary=b').send('--b\r\nContent-Disposition: form-data; name="file"; filename="a.md"\r\n\r\ncut').expect(400);
  await people.maya.get('/api/documents/%').expect(400);
});

test('the API loads and imports on hosts that cannot require() ES modules', { skip: !process.allowedNodeEnvironmentFlags.has('--no-experimental-require-module') }, () => {
  const script = "require('./src/app'); require('./src/services/importService').convertFile({ originalname: 'a.md', size: 3, buffer: Buffer.from('# a') }).then((r) => process.stdout.write(r.text))";
  const { stdout, stderr } = spawnSync(process.execPath, ['--no-experimental-require-module', '-e', script], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.equal(stdout, 'a', stderr);
});
