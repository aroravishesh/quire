import Highlight from "@tiptap/extension-highlight";
import Link from "@tiptap/extension-link";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import { CommentMarks } from "./comment-marks";

export const SAFE_LINK = /^(https?:|mailto:|tel:)/i;

/** Keeps a link's address and nothing else, such as styling that came along with pasted text. */
const SafeLink = Link.extend({
  addAttributes: () => ({ href: { default: null, parseHTML: (element: HTMLElement) => element.getAttribute("href") } }),
}).configure({ openOnClick: "whenNotEditable", defaultProtocol: "https", isAllowedUri: (uri) => SAFE_LINK.test(uri ?? "") });

/** Must match the schema in backend/src/services/contentService.js, which checks every save. */
export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: false,
    // It would add an empty line, and so a save, to documents that were only opened.
    trailingNode: false,
  }),
  SafeLink,
  Highlight,
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit,
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  CommentMarks,
  Placeholder.configure({ placeholder: "Start writing, or import a file from the menu above…" }),
];

/** "example.com" -> "https://example.com". Returns null for anything we would not link to. */
export function normaliseLink(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  if (SAFE_LINK.test(text)) return text;
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(text)) return `mailto:${text}`;
  return /^[^\s:/]+\.[^\s:/]+(:\d+)?([/?#]\S*)?$/.test(text) ? `https://${text}` : null;
}
