import type { JSONContent } from "@tiptap/core";
import type { DocumentStatus, DocumentSummary, FullDocument, ShareRole, User, Version, VersionSummary, View } from "./types";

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

const doc = (id: string) => `/documents/${encodeURIComponent(id)}`;

export const api = {
  login: (email: string, password: string) => request<{ user: User }>("POST", "/auth/login", { email, password }),
  logout: () => request<void>("POST", "/auth/logout"),
  me: () => request<{ user: User }>("GET", "/auth/me"),
  people: () => request<{ people: User[] }>("GET", "/auth/people"),

  list: (view: View, q: string) => request<{ documents: DocumentSummary[] }>("GET", `/documents?${new URLSearchParams({ view, q })}`),
  create: (body: { title?: string; content?: JSONContent }) => request<{ document: FullDocument }>("POST", "/documents", body),
  importFile: (file: File) => request<{ document: FullDocument; warnings: string[] }>("POST", "/documents/import", fileBody(file)),
  convertFile: (file: File) => request<{ content: JSONContent; warnings: string[] }>("POST", "/documents/convert", fileBody(file)),

  get: (id: string) => request<{ document: FullDocument }>("GET", doc(id)),
  status: (id: string) => request<DocumentStatus>("GET", `${doc(id)}/status`),
  rename: (id: string, title: string) => request<{ document: FullDocument }>("PATCH", `${doc(id)}/title`, { title }),
  save: (id: string, content: JSONContent, baseRevision: number, overwrite: boolean) =>
    request<{ revision: number }>("PUT", `${doc(id)}/content`, { content, baseRevision, overwrite }),

  trash: (id: string) => request<void>("DELETE", doc(id)),
  restore: (id: string) => request<{ document: FullDocument }>("POST", `${doc(id)}/restore`),
  deleteForever: (id: string) => request<void>("DELETE", `${doc(id)}/permanent`),

  share: (id: string, email: string, role: ShareRole) => request<{ document: FullDocument }>("PUT", `${doc(id)}/shares`, { email, role }),
  unshare: (id: string, userId: string) => request<void>("DELETE", `${doc(id)}/shares/${userId}`),

  versions: (id: string) => request<{ versions: VersionSummary[] }>("GET", `${doc(id)}/versions`),
  version: (id: string, versionId: string) => request<{ version: Version }>("GET", `${doc(id)}/versions/${versionId}`),
  restoreVersion: (id: string, versionId: string, baseRevision: number) =>
    request<{ document: FullDocument }>("POST", `${doc(id)}/versions/${versionId}/restore`, { baseRevision }),
};
