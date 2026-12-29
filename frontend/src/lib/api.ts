import type { JSONContent } from "@tiptap/core";
import type { ActivityEntry, CommentThread, DocumentSummary, FullDocument, Notice, Overview, ShareRole, Status, SyncReply, User, Version, VersionSummary, View } from "./types";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: { revision?: number; editedBy?: User | null };

  constructor(status: number, code: string, message: string, details?: ApiError["details"]) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** The sentence to show someone when a request fails. */
export const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : "Something went wrong. Please try again.");

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isFile = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body && !isFile ? { "Content-Type": "application/json" } : undefined,
      body: isFile ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "OFFLINE", "We cannot reach Quire. Check your connection.");
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = data?.error;
    throw new ApiError(response.status || 500, error?.code ?? "UNKNOWN", error?.message ?? "Quire is not responding. Please try again shortly.", error?.details);
  }
  return data;
}

function fileBody(file: File) {
  const form = new FormData();
  form.append("file", file);
  return form;
}

export type Sort = "recent" | "title";

const doc = (id: string) => `/documents/${encodeURIComponent(id)}`;

export const api = {
  signup: (name: string, email: string, password: string) => request<{ user: User }>("POST", "/auth/signup", { name, email, password }),
  login: (email: string, password: string) => request<{ user: User }>("POST", "/auth/login", { email, password }),
  logout: () => request<void>("POST", "/auth/logout"),
  logoutEverywhere: () => request<void>("POST", "/auth/logout-everywhere"),
  me: () => request<{ user: User }>("GET", "/auth/me"),
  people: () => request<{ people: User[] }>("GET", "/auth/people"),

  notifications: () => request<{ notifications: Notice[] }>("GET", "/auth/notifications"),
  readNotifications: () => request<void>("POST", "/auth/notifications/read"),
  overview: () => request<Overview>("GET", "/documents/overview"),

  list: (view: View, q: string, { sort = "recent", page = 0 }: { sort?: Sort; page?: number } = {}) =>
    request<{ documents: DocumentSummary[]; more: boolean }>("GET", `/documents?${new URLSearchParams({ view, q, sort, page: String(page) })}`),
  create: (body: { title?: string; content?: JSONContent }) => request<{ document: FullDocument }>("POST", "/documents", body),
  importFile: (file: File) => request<{ document: FullDocument; warnings: string[] }>("POST", "/documents/import", fileBody(file)),
  convertFile: (file: File) => request<{ content: JSONContent; warnings: string[] }>("POST", "/documents/convert", fileBody(file)),

  get: (id: string) => request<{ document: FullDocument }>("GET", doc(id)),
  sync: (id: string, body: { version: number; clientId: string; steps?: unknown[]; cursor: { anchor: number; head: number } | null }) =>
    request<SyncReply>("POST", `${doc(id)}/sync`, body),
  copy: (id: string) => request<{ document: FullDocument }>("POST", `${doc(id)}/copy`),
  star: (id: string, starred: boolean) => request<void>("PUT", `${doc(id)}/star`, { starred }),
  rename: (id: string, title: string) => request<{ document: FullDocument }>("PATCH", `${doc(id)}/title`, { title }),
  /** Replaces everything. Ordinary typing goes through sync. */
  overwrite: (id: string, content: JSONContent, baseRevision: number) => request<{ revision: number }>("PUT", `${doc(id)}/content`, { content, baseRevision, overwrite: true }),

  trash: (id: string) => request<void>("DELETE", doc(id)),
  restore: (id: string) => request<{ document: FullDocument }>("POST", `${doc(id)}/restore`),
  deleteForever: (id: string) => request<void>("DELETE", `${doc(id)}/permanent`),

  share: (id: string, email: string, role: ShareRole, expiresAt?: string | null) => request<{ document: FullDocument }>("PUT", `${doc(id)}/shares`, { email, role, expiresAt }),
  unshare: (id: string, userId: string) => request<void>("DELETE", `${doc(id)}/shares/${userId}`),

  setStatus: (id: string, status: Status) => request<{ document: FullDocument }>("PUT", `${doc(id)}/status`, { status }),
  activityCsvUrl: (id: string) => `/api${doc(id)}/activity.csv`,
  transfer: (id: string, userId: string) => request<{ document: FullDocument }>("PUT", `${doc(id)}/owner`, { userId }),

  activity: (id: string) => request<{ activity: ActivityEntry[] }>("GET", `${doc(id)}/activity`),
  comments: (id: string) => request<{ comments: CommentThread[] }>("GET", `${doc(id)}/comments`),
  comment: (id: string, body: { body: string; quote?: string; parent?: string }) => request<{ comments: CommentThread[] }>("POST", `${doc(id)}/comments`, body),
  resolve: (id: string, commentId: string, resolved: boolean) => request<{ comments: CommentThread[] }>("PUT", `${doc(id)}/comments/${commentId}/resolved`, { resolved }),
  deleteComment: (id: string, commentId: string) => request<{ comments: CommentThread[] }>("DELETE", `${doc(id)}/comments/${commentId}`),

  versions: (id: string) => request<{ versions: VersionSummary[] }>("GET", `${doc(id)}/versions`),
  version: (id: string, versionId: string) => request<{ version: Version }>("GET", `${doc(id)}/versions/${versionId}`),
  restoreVersion: (id: string, versionId: string, baseRevision: number) =>
    request<{ document: FullDocument }>("POST", `${doc(id)}/versions/${versionId}/restore`, { baseRevision }),
};
