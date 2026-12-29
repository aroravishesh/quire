const path = require('path');
const { Readable } = require('stream');
const JSZip = require('jszip');
const mammoth = require('mammoth');
const { Marked } = require('marked');
const { generateJSON } = require('@tiptap/html/server');
const config = require('../config');
const ApiError = require('../utils/ApiError');
const { EMPTY, extensions, parseContent } = require('./contentService');

const SUPPORTED = ['.txt', '.md', '.docx'];
/** A small file can unpack into a huge one. These stop it before it fills the server's memory. */
const MAX_XML_BYTES = 3 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 40 * 1024 * 1024;
const MAX_BLOCKS = 10_000;

const TOO_LONG = () => new ApiError(413, 'CONTENT_TOO_LARGE', 'This file is too long to import. Try splitting it into two.');

/** Writes checklists the way the editor reads them. */
const markdown = new Marked({
  gfm: true,
  renderer: {
    list(token) {
      if (token.ordered || !token.items.length || !token.items.every((i) => i.task)) return false;
      const items = token.items.map((i) => `<li data-type="taskItem" data-checked="${!!i.checked}">${this.parser.parse(i.tokens, !!i.loose).replace(/<input[^<>]*>/g, '')}</li>`);
      return `<ul data-type="taskList">${items.join('')}</ul>`;
    },
  },
});

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function decodeText(buffer) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    if (text.includes('\u0000')) throw new Error('binary');
    return text;
  } catch {
    throw ApiError.badRequest('This file is not plain text. Save it as UTF-8 text and try again.', 'UNREADABLE_FILE');
  }
}

/** Blank lines separate paragraphs; single line breaks are kept. */
function textToHtml(text) {
  return text
    .split(/\r?\n\s*\r?\n/)
    .filter((block) => block.trim())
    .map((block) => `<p>${escapeHtml(block.trim()).replace(/\r?\n/g, '<br>')}</p>`)
    .join('');
}

/** Unpacks piece by piece and stops at the limit, without trusting the sizes the file claims. */
async function assertUnpacksSmall(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  let total = 0;
  for (const entry of Object.values(zip.files)) {
    let size = 0;
    for await (const chunk of new Readable().wrap(entry.nodeStream())) {
      size += chunk.length;
      total += chunk.length;
      if (total > MAX_UNPACKED_BYTES || (/\.(xml|rels)$/i.test(entry.name) && size > MAX_XML_BYTES)) throw TOO_LONG();
    }
  }
}

function markdownToHtml(text) {
  try {
    return markdown.parse(text);
  } catch {
    throw ApiError.badRequest('We could not read the formatting in this Markdown file.', 'UNREADABLE_FILE');
  }
}

async function docxToHtml(buffer) {
  try {
    await assertUnpacksSmall(buffer);
    const { value } = await mammoth.convertToHtml(
      { buffer },
      { styleMap: ['u => u', "p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh"],
        // Pictures are left out, so do not read them. The empty tag is there to be counted.
        convertImage: mammoth.images.imgElement(async () => ({ src: '' })),
      },
    );
    return value;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw ApiError.badRequest('We could not open this Word file. It may be damaged or password protected.', 'UNREADABLE_FILE');
  }
}

/** Counts what the editor cannot hold, so the person is told instead of finding out later. */
function findLosses(html) {
  const warnings = [];
  const images = (html.match(/<img\b/gi) || []).length;
  if (images) warnings.push(`${images} image${images === 1 ? ' was' : 's were'} left out`);
  return warnings;
}

/** Turns an uploaded file into { title, content, text, warnings }. */
async function convertFile(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!SUPPORTED.includes(ext)) {
    throw ApiError.badRequest(`Only ${SUPPORTED.join(', ')} files can be imported.`, 'UNSUPPORTED_FILE');
  }
  if (!file.size) throw ApiError.badRequest('This file is empty.', 'EMPTY_FILE');

  let html;
  if (ext === '.docx') html = await docxToHtml(file.buffer);
  else {
    const text = decodeText(file.buffer);
    html = ext === '.md' ? markdownToHtml(text) : textToHtml(text);
  }

  const blocks = html.match(/<(?:p|h[1-6]|li|t[rdh]|blockquote|pre|hr|br)\b/gi)?.length ?? 0;
  if (html.length > config.maxContentBytes || blocks > MAX_BLOCKS) throw TOO_LONG();

  const warnings = findLosses(html);
  // The editor has three heading sizes; deeper ones become the smallest.
  const simplified = html.replace(/<img\b[^<>]*>/gi, '').replace(/<(\/?)h[4-6]\b/gi, '<$1h3');
  const json = simplified.trim() ? generateJSON(simplified, extensions) : EMPTY;
  const title = path.basename(file.originalname, path.extname(file.originalname)).trim().slice(0, 200) || 'Imported document';
  return { title, ...parseContent(json), warnings };
}

module.exports = { SUPPORTED, convertFile };
