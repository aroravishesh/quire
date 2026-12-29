import Highlight from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import { CommentMarks } from "./comment-marks";

export const SAFE_LINK = /^(https?:|mailto:|tel:)/i;

/** Must match the schema in backend/src/services/contentService.js, which checks every save. */
export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: "whenNotEditable", defaultProtocol: "https", isAllowedUri: (uri) => SAFE_LINK.test(uri ?? "") },
    // It would add an empty line, and so a save, to documents that were only opened.
    trailingNode: false,
  }),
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
