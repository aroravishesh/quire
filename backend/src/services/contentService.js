const { getSchema } = require('@tiptap/core');
const Highlight = require('@tiptap/extension-highlight').default;
const { TaskItem, TaskList } = require('@tiptap/extension-list');
const { TableKit } = require('@tiptap/extension-table');
const TextAlign = require('@tiptap/extension-text-align').default;
const { Step } = require('@tiptap/pm/transform');
const StarterKit = require('@tiptap/starter-kit').default;
const config = require('../config');
const ApiError = require('../utils/ApiError');

const HEADING_LEVELS = [1, 2, 3];

const SAFE_LINK = /^(https?:|mailto:|tel:)/i;

/** Must match the editor's extensions in frontend/src/lib/editor-extensions.ts. */
const extensions = [
  StarterKit.configure({
    heading: { levels: HEADING_LEVELS },
    // Imported links that point nowhere useful (relative paths, scripts) become plain text.
    link: { isAllowedUri: (uri) => SAFE_LINK.test(uri ?? '') },
  }),
  Highlight,
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
];
const schema = getSchema(extensions);

const EMPTY = { type: 'doc', content: [{ type: 'paragraph' }] };
const isSpan = (n) => Number.isInteger(n) && n >= 1 && n <= 100;

/** The schema checks which attributes exist; this checks that their values are ones the editor writes. */
function assertAttributes({ type, attrs }) {
  const ok = {
    heading: () => HEADING_LEVELS.includes(attrs.level),
    taskItem: () => typeof attrs.checked === 'boolean',
    tableCell: () => isSpan(attrs.colspan) && isSpan(attrs.rowspan) && (attrs.colwidth === null || (Array.isArray(attrs.colwidth) && attrs.colwidth.every((w) => w === null || Number.isFinite(w)))),
  };
  ok.tableHeader = ok.tableCell;
  if (ok[type.name] && !ok[type.name]()) throw new Error(`bad ${type.name}`);
  if (attrs.textAlign && !['left', 'center', 'right', 'justify'].includes(attrs.textAlign)) throw new Error('bad alignment');
}

/** Leaves out attributes that have no value, which is most of them. */
const compact = (key, value) => {
  if (key !== 'attrs') return value;
  const set = Object.entries(value).filter(([, v]) => v !== null);
  return set.length ? Object.fromEntries(set) : undefined;
};

const INVALID = () => ApiError.badRequest('The document content is not in a format we can read.', 'INVALID_CONTENT');
const TOO_LONG = () => new ApiError(413, 'CONTENT_TOO_LARGE', 'This document is too long to save. Try splitting it into two.');

/**
 * Checks content against the editor's own schema, so nothing that the editor
 * could not have written is ever stored (unknown nodes, script links, broken structure).
 */
function parseContent(input) {
  if (!input || typeof input !== 'object' || input.type !== 'doc') {
    throw INVALID();
  }
  if (Buffer.byteLength(JSON.stringify(input)) > config.maxContentBytes) {
    throw TOO_LONG();
  }
  try {
    return describe(schema.nodeFromJSON(input));
  } catch {
    throw INVALID();
  }
}

/** Runs an editor's operations on stored content. Fails if any of them does not fit, or leaves content we would not store. */
function applySteps(content, steps) {
  let doc = schema.nodeFromJSON(content);
  let result;
  try {
    for (const json of steps) {
      const { doc: next, failed } = Step.fromJSON(schema, json).apply(doc);
      if (failed) throw new Error(failed);
      doc = next;
    }
    result = describe(doc);
  } catch {
    throw INVALID();
  }
  if (Buffer.byteLength(JSON.stringify(result.content)) > config.maxContentBytes) throw TOO_LONG();
  return result;
}

/** Checks a document and returns what is stored for it. */
function describe(doc) {
  doc.check();
  doc.descendants((node) => {
    assertAttributes(node);
    for (const mark of node.marks) {
      if (mark.type.name === 'link' && !SAFE_LINK.test(mark.attrs.href)) throw new Error('unsafe link');
    }
  });
  const text = doc.textBetween(0, doc.content.size, '\n', ' ').trim();
  return { content: JSON.parse(JSON.stringify(doc.toJSON(), compact)), text, preview: text.slice(0, 400) };
}

module.exports = { applySteps, EMPTY, extensions, parseContent };
