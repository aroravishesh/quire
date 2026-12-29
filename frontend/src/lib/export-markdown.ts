import TurndownService from "turndown";

/** Markdown has no underline, so it is kept as the HTML tag that Markdown allows. */
export function toMarkdown(html: string) {
  const service = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced", hr: "---" });
  service.keep(["u"]);
  service.addRule("strike", { filter: ["s", "del"], replacement: (text) => `~~${text}~~` });
  service.addRule("task", {
    filter: (node) => node.nodeName === "LI" && node.getAttribute("data-type") === "taskItem",
    replacement: (_, node) => `- [${(node as Element).getAttribute("data-checked") === "true" ? "x" : " "}] ${service.turndown((node as Element).querySelector("div")?.innerHTML ?? "").replace(/\n+/g, "\n  ")}\n`,
  });
  service.addRule("table", {
    filter: "table",
    replacement: (_, node) => {
      const rows = [...(node as HTMLTableElement).rows].map((row) => `| ${[...row.cells].map((cell) => service.turndown(cell.innerHTML).replace(/\n+/g, " ").replace(/\|/g, "\\|")).join(" | ")} |`);
      const columns = (node as HTMLTableElement).rows[0]?.cells.length ?? 0;
      return `\n\n${[rows[0], `|${" --- |".repeat(columns)}`, ...rows.slice(1)].join("\n")}\n\n`;
    },
  });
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
