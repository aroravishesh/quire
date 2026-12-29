export type SaveState =
  | { kind: "saved" }
  | { kind: "unsaved" }
  | { kind: "saving" }
  /** `retrying`: we will try again by ourselves. Otherwise the content itself was refused. */
  | { kind: "error"; message: string; retrying: boolean }
  /** The document was replaced while this editor had unsent changes. The person chooses. */
  | { kind: "conflict"; revision: number; editedBy: string }
  /** Access was taken away, the document was locked, or it is gone. */
  | { kind: "blocked"; message: string };

export type Change = { steps: unknown[]; clientId: string };
export type Reply = { accepted: boolean; changes: Change[]; resync: boolean; revision: number; editedBy: string | null };

type Failure = { status?: number; code?: string; message?: string };

type Options<R extends Reply> = {
  /** What was typed here and is not on the server yet, or null. */
  unsent: () => unknown[] | null;
  send: (steps: unknown[] | undefined) => Promise<R>;
  /** Puts other people's operations into the editor, moving unsent ones on top of them. */
  receive: (changes: Change[]) => void;
  /** The server no longer has the operations we missed, and nothing is unsent: load the document again. */
  reload: () => Promise<void>;
  onReply: (reply: R) => void;
  onState: (state: SaveState) => void;
  delay?: number;
  retryDelay?: number;
};

/**
 * Keeps one editor and the server the same. Sends operations a moment after
 * they are typed and brings back everyone else's. One request runs at a time.
 */
export class Syncer<R extends Reply> {
  private state: SaveState = { kind: "saved" };
  private running: Promise<void> | null = null;
  private draining = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  /** Changes when the document is replaced, so an answer about the old one is ignored. */
  private generation = 0;
  private readonly options: Options<R>;

  constructor(options: Options<R>) {
    this.options = options;
  }

  /** True when the server has everything that was typed. */
  get isClean() {
    return this.state.kind === "saved" && !this.options.unsent();
  }

  /** True when unsent text will not go out by itself. */
  get isStuck() {
    return this.isStopped || (this.state.kind === "error" && !this.state.retrying);
  }

  private get isStopped() {
    return this.state.kind === "conflict" || this.state.kind === "blocked";
  }

  /** Call after every local change. */
  changed() {
    if (this.isStopped) return;
    if (this.state.kind !== "saving") this.set({ kind: "unsaved" });
    this.schedule(this.options.delay ?? 400);
  }

  /** Asks what is new, and sends anything unsent along the way. */
  sync(): Promise<void> {
    if (this.isStopped) return Promise.resolve();
    clearTimeout(this.timer);
    this.running ??= this.run().finally(() => { this.running = null; this.draining = false; });
    return this.running;
  }

  /** Sends everything now. Returns whether the server has it all. */
  async flush(): Promise<boolean> {
    if (!this.options.unsent()) return true;
    this.draining = true;
    await this.sync();
    return !this.options.unsent();
  }

  /** The editor now shows exactly what the server has. */
  reset() {
    clearTimeout(this.timer);
    this.generation++;
    this.failures = 0;
    this.set({ kind: "saved" });
  }

  block(message: string) {
    clearTimeout(this.timer);
    this.set({ kind: "blocked", message });
  }

  private async run() {
    const { unsent, send, receive, reload, onReply } = this.options;
    const { generation } = this;
    for (;;) {
      const steps = unsent() ?? undefined;
      if (steps) this.set({ kind: "saving" });
      let reply: R;
      try {
        reply = await send(steps);
      } catch (error) {
        if (generation !== this.generation) return;
        this.fail(error as Failure);
        return;
      }
      if (generation !== this.generation) return;
      this.failures = 0;
      onReply(reply);
      if (reply.resync) {
        if (unsent()) return this.set({ kind: "conflict", revision: reply.revision, editedBy: reply.editedBy ?? "Someone" });
        return reload();
      }
      receive(reply.changes);
      if (!unsent()) return this.set({ kind: "saved" });
      // Sent, but more was typed meanwhile: wait for a natural pause, unless someone is waiting on us.
      if ((reply.accepted || !steps) && !this.draining) return this.changed();
    }
  }

  private fail({ status = 0, code, message = "Could not save." }: Failure) {
    if (status === 403 || status === 404 || code === "IN_TRASH" || code === "APPROVED") return this.block(message);
    // Nothing of this person's is at risk, and the next check will ask again.
    if (!this.options.unsent()) return;
    // No connection, a server fault or an expired session can pass; refused content cannot until it changes.
    const retrying = status === 0 || status === 401 || status === 429 || status >= 500;
    this.set({ kind: "error", message, retrying });
    if (retrying) this.schedule(Math.min((this.options.retryDelay ?? 1500) * 2 ** this.failures++, 30_000));
  }

  private schedule(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.sync(), ms);
  }

  private set(state: SaveState) {
    if (state.kind === "saved" && this.state.kind === "saved") return;
    this.state = state;
    this.options.onState(state);
  }
}
