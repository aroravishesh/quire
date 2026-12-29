import type { JSONContent } from "@tiptap/core";

const heading = (text: string): JSONContent => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const paragraph = (text?: string): JSONContent => ({ type: "paragraph", ...(text && { content: [{ type: "text", text }] }) });
const list = (type: "bulletList" | "orderedList", ...items: string[]): JSONContent => ({
  type,
  content: items.map((item) => ({ type: "listItem", content: [paragraph(item)] })),
});

export const TEMPLATES: { key: string; name: string; note: string; title?: string; content?: JSONContent }[] = [
  { key: "blank", name: "Blank document", note: "Start from nothing" },
  {
    key: "meeting",
    name: "Meeting notes",
    note: "Agenda, decisions, actions",
    title: "Meeting notes",
    content: {
      type: "doc",
      content: [heading("Agenda"), list("orderedList", "First topic", "Second topic"), heading("Decisions"), list("bulletList", "What we agreed, and why"), heading("Actions"), list("bulletList", "Who does what, by when")],
    },
  },
  {
    key: "brief",
    name: "Project brief",
    note: "Problem, scope, measures",
    title: "Project brief",
    content: {
      type: "doc",
      content: [heading("Problem"), paragraph("Who has this problem, and what does it cost them?"), heading("In scope"), list("bulletList", "The smallest version that helps"), heading("Out of scope"), list("bulletList", "What we are choosing not to do"), heading("How we will know it worked"), paragraph("One number, and where it is today.")],
    },
  },
];
