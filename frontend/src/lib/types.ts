import type { JSONContent } from "@tiptap/core";
import type { Reply } from "./syncer";

export type User = { id: string; name: string; email: string; title: string; color: string };
export type ShareRole = "viewer" | "commenter" | "editor";
export type Role = "owner" | ShareRole;
export type Status = "draft" | "review" | "approved";
export type View = "all" | "owned" | "shared" | "starred" | "trash";

export type DocumentSummary = {
  id: string;
  title: string;
  excerpt: string;
  role: Role;
  owner: User;
  people: { user: User; role: ShareRole; expiresAt: string | null; expired: boolean }[];
  status: Status;
  lastEditedBy: User | null;
  importedFrom: string | null;
  starred: boolean;
  revision: number;
  updatedAt: string;
  deletedAt: string | null;
};

export type FullDocument = DocumentSummary & { content: JSONContent };
export type Person = User & { cursor: { anchor: number; head: number } | null };
export type SyncReply = Reply & { role: Role; title: string; deletedAt: string | null; status: Status; comments: string; here: Person[] };
export type Overview = { owned: number; shared: number; starred: number; openComments: number };
export type CommentEntry = { id: string; body: string; quote: string; author: User | null; at: string; resolvedAt: string | null; resolvedBy: User | null };
export type CommentThread = CommentEntry & { replies: CommentEntry[] };
export type ActivityType =
  | "created" | "imported" | "copied" | "renamed" | "edited" | "version_restored" | "shared" | "role_changed"
  | "access_removed" | "left" | "owner_changed" | "status_changed" | "commented" | "resolved" | "trashed" | "restored";
export type ActivityEntry = { id: string; type: ActivityType; detail: string; at: string; actor: User | null; person: User | null };
export type Notice = { id: string; type: "shared" | "owner_changed" | "status_changed" | "commented"; detail: string; at: string; read: boolean; actor: User; document: { id: string; title: string } };
export type VersionSummary = { id: string; revision: number; editedBy: User | null; editedAt: string; excerpt: string; words: number };
export type Version = { id: string; revision: number; editedAt: string; content: JSONContent };
