import type { JSONContent } from "@tiptap/core";

export type User = { id: string; name: string; email: string; title: string; color: string };
export type ShareRole = "viewer" | "editor";
export type Role = "owner" | ShareRole;
export type View = "all" | "owned" | "shared" | "trash";

export type DocumentSummary = {
  id: string;
  title: string;
  excerpt: string;
  role: Role;
  owner: User;
  people: { user: User; role: ShareRole }[];
  lastEditedBy: User | null;
  importedFrom: string | null;
  revision: number;
  updatedAt: string;
  deletedAt: string | null;
};

export type FullDocument = DocumentSummary & { content: JSONContent };
export type DocumentStatus = { revision: number; role: Role; title: string; deletedAt: string | null };
export type VersionSummary = { id: string; revision: number; editedBy: User | null; editedAt: string; excerpt: string; words: number };
export type Version = { id: string; revision: number; editedAt: string; content: JSONContent };
