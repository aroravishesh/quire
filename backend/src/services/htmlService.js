const { DOMParser } = require('@tiptap/pm/model');
const { schema } = require('./contentService');

// These two packages are ES modules only. Some hosts refuse to require() those, so they are imported when first needed.
let markdown;
async function markdownToHtml(text) {
  if (!markdown) {
    const { Marked } = await import('marked');
    markdown = new Marked({
      gfm: true,
      renderer: {
        /** Writes checklists the way the editor reads them. */
        list(token) {
          if (token.ordered || !token.items.length || !token.items.every((i) => i.task)) return false;
          const items = token.items.map((i) => `<li data-type="taskItem" data-checked="${!!i.checked}">${this.parser.parse(i.tokens, !!i.loose).replace(/<input[^<>]*>/g, '')}</li>`);
          return `<ul data-type="taskList">${items.join('')}</ul>`;
        },
      },
    });
  }
  return markdown.parse(text);
}

/** Reads HTML into the editor's format. Anything the editor has no place for is left out. */
async function htmlToContent(html) {
  const { Window } = await import('happy-dom');
  const window = new Window({
    settings: { disableJavaScriptEvaluation: true, disableJavaScriptFileLoading: true, disableCSSFileLoading: true, disableIframePageLoading: true, disableComputedStyleRendering: true },
  });
  try {
    const page = new window.DOMParser().parseFromString(`<!DOCTYPE html><html><body>${html}</body></html>`, 'text/html');
    return DOMParser.fromSchema(schema).parse(page.body).toJSON();
  } finally {
    await window.happyDOM.close();
  }
}

module.exports = { htmlToContent, markdownToHtml };
