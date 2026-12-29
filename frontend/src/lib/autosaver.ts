export type SaveState =
  | { kind: "saved" }
  | { kind: "unsaved" }
  | { kind: "saving" }
  /** `retrying`: we will try again by ourselves. Otherwise the content itself was refused. */
  | { kind: "error"; message: string; retrying: boolean }
  /** Someone else saved first. Nothing is sent until the person chooses. */
  | { kind: "conflict"; revision: number; editedBy: string }
  /** Access was taken away, or the document is gone. */
  | { kind: "blocked"; message: string };

type Failure = { status?: number; code?: string; message?: string; details?: { revision?: number; editedBy?: { name: string } | null } };

type Options<T> = {
  revision: number;
  save: (content: T, baseRevision: number, overwrite: boolean) => Promise<{ revision: number }>;
  onState: (state: SaveState) => void;
  delay?: number;
  retryDelay?: number;
};

/**
 * Saves the latest content a moment after typing stops. Only one save runs at a
 * time, and each names the revision it builds on, so the server can refuse to
 * overwrite someone else's work.
 */
export class Autosaver<T> {
  revision: number;
  private state: SaveState = { kind: "saved" };
  private pending: { read: () => T } | null = null;
  private overwrite = false;
  private running: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  private readonly options: Options<T>;

  constructor(options: Options<T>) {
    this.options = options;
    this.revision = options.revision;
  }

  /** True when the server has everything that was typed. */
  get isClean() {
    return !this.pending && !this.running && this.state.kind === "saved";
  }

  change(read: () => T) {
    this.pending = { read };
    if (this.state.kind === "conflict" || this.state.kind === "blocked") return;
    if (!this.running) this.set({ kind: "unsaved" });
    this.schedule(this.options.delay ?? 1000);
  }

  /** Saves now instead of waiting. Resolves when there is nothing left to send, or sending failed. */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.state.kind === "conflict" || this.state.kind === "blocked") return Promise.resolve();
    this.running ??= this.run().finally(() => { this.running = null; });
    return this.running;
  }

  /** After a conflict: write our content over theirs. Theirs stays in the version history. */
  keepMine(): Promise<void> {
    if (this.state.kind !== "conflict") return Promise.resolve();
    this.revision = this.state.revision;
    this.overwrite = true;
    this.set({ kind: "unsaved" });
    return this.flush();
  }

  /** The editor now shows this revision from the server; forget anything unsent. */
  accept(revision: number) {
    clearTimeout(this.timer);
    this.revision = revision;
    this.pending = null;
    this.overwrite = false;
    this.set({ kind: "saved" });
  }

  private async run() {
    while (this.pending) {
      const sending = this.pending;
      this.set({ kind: "saving" });
      try {
        const { revision } = await this.options.save(sending.read(), this.revision, this.overwrite);
        this.revision = revision;
        this.overwrite = false;
        this.failures = 0;
        if (this.pending === sending) this.pending = null;
      } catch (error) {
        this.fail(error as Failure);
        return;
      }
    }
    this.set({ kind: "saved" });
  }

  private fail({ status = 0, code, message = "Could not save.", details }: Failure) {
    if (code === "REVISION_CONFLICT" && details?.revision) {
      this.set({ kind: "conflict", revision: details.revision, editedBy: details.editedBy?.name ?? "Someone" });
    } else if (status === 403 || status === 404 || code === "IN_TRASH") {
      this.set({ kind: "blocked", message });
    } else {
      // No connection, a server fault or an expired session can pass; refused content cannot until it changes.
      const retrying = status === 0 || status === 401 || status === 429 || status >= 500;
      this.set({ kind: "error", message, retrying });
      if (retrying) this.schedule(Math.min((this.options.retryDelay ?? 2000) * 2 ** this.failures++, 30_000));
    }
  }

  private schedule(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  private set(state: SaveState) {
    this.state = state;
    this.options.onState(state);
  }
}
