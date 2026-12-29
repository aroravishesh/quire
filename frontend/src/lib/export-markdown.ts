import TurndownService from "turndown";

/** Markdown has no underline, so it is kept as the HTML tag that Markdown allows. */
export function toMarkdown(html: string) {
  const service = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced", hr: "---" });
  service.keep(["u"]);
  service.addRule("strike", { filter: ["s", "del"], replacement: (text) => `~~${text}~~` });
  return `${service.turndown(html)}\n`;
}

export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "document"}.md`;
  link.click();
  URL.revokeObjectURL(url);
}
