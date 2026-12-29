const { getSchema } = require('@tiptap/core');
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
];
const schema = getSchema(extensions);

const EMPTY = { type: 'doc', content: [{ type: 'paragraph' }] };
/**
 * Checks content against the editor's own schema, so nothing that the editor
 * could not have written is ever stored (unknown nodes, script links, broken structure).
 */
function parseContent(input) {
  if (!input || typeof input !== 'object' || input.type !== 'doc') {
    throw ApiError.badRequest('The document content is not in a format we can read.', 'INVALID_CONTENT');
  }
  if (Buffer.byteLength(JSON.stringify(input)) > config.maxContentBytes) {
    throw new ApiError(413, 'CONTENT_TOO_LARGE', 'This document is too long to save. Try splitting it into two.');
  }
  let doc;
  try {
    doc = schema.nodeFromJSON(input);
    doc.check();
    doc.descendants((node) => {
      if (node.type.name === 'heading' && !HEADING_LEVELS.includes(node.attrs.level)) throw new Error('heading level');
      for (const mark of node.marks) {
        if (mark.type.name === 'link' && !SAFE_LINK.test(mark.attrs.href)) throw new Error('unsafe link');
      }
    });
  } catch {
    throw ApiError.badRequest('The document content is not in a format we can read.', 'INVALID_CONTENT');
  }
  return {
    content: JSON.parse(JSON.stringify(doc.toJSON())),
    text: doc.textBetween(0, doc.content.size, '\n', ' ').trim(),
  };
}

module.exports = { EMPTY, extensions, parseContent };
