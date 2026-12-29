const path = require('path');
const mammoth = require('mammoth');
const { marked } = require('marked');
const { generateJSON } = require('@tiptap/html/server');
const ApiError = require('../utils/ApiError');
const { EMPTY, extensions, parseContent } = require('./contentService');

const SUPPORTED = ['.txt', '.md', '.docx'];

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

async function docxToHtml(buffer) {
  try {
    const { value } = await mammoth.convertToHtml(
      { buffer },
      { styleMap: ['u => u', "p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh"] },
    );
    return value;
  } catch {
    throw ApiError.badRequest('We could not open this Word file. It may be damaged or password protected.', 'UNREADABLE_FILE');
  }
}

/** Counts what the editor cannot hold, so the person is told instead of finding out later. */
function findLosses(html) {
  const warnings = [];
  const images = (html.match(/<img\b/gi) || []).length;
  if (images) warnings.push(`${images} image${images === 1 ? ' was' : 's were'} left out`);
  if (/<table\b/i.test(html)) warnings.push('tables were turned into plain paragraphs');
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
    html = ext === '.md' ? marked.parse(text, { async: false, gfm: true }) : textToHtml(text);
  }

  const warnings = findLosses(html);
  // The editor has three heading sizes; deeper ones become the smallest.
  const simplified = html.replace(/<img\b[^>]*>/gi, '').replace(/<(\/?)h[4-6]\b/gi, '<$1h3');
  const json = simplified.trim() ? generateJSON(simplified, extensions) : EMPTY;
  const title = path.basename(file.originalname, path.extname(file.originalname)).trim().slice(0, 200) || 'Imported document';
  return { title, ...parseContent(json), warnings };
}

module.exports = { SUPPORTED, convertFile };
