/**
 * A few AI runs at a time, each shared by everyone who waits for its result. The newest request is
 * started first (it is the one on screen); a run nobody waits for any more is dropped before it
 * starts, or stopped while it runs, so selecting one thing after another never piles up model calls.
 */
export class AiRunQueue<T> {
  private readonly runs = new Map<string, Run<T>>();
  private readonly waiting: Array<Run<T>> = [];
  private active = 0;

  constructor(private readonly maxRunning: number) {}

  /**
   * The result of the run for `key`, started (or queued) when there is none yet. `wanted` is this
   * waiter's own interest: when it aborts, this waiter gets null at once, and a run nobody else waits
   * for is dropped or stopped. `stillWanted` says whether the run is still worth doing at all (the
   * map it is about is still on screen), checked again by `prune`.
   */
  join(
    key: string,
    work: (signal: AbortSignal) => Promise<T | null>,
    options: { wanted?: AbortSignal; stillWanted?: () => boolean } = {}
  ): Promise<T | null> {
    const { wanted } = options;
    if (wanted?.aborted) return Promise.resolve(null);
    let run = this.runs.get(key);
    if (!run) {
      run = new Run(key, work, options.stillWanted ?? (() => true));
      this.runs.set(key, run);
      // The newest first: it is the one the reader is looking at now.
      this.waiting.unshift(run);
    }
    const own = run;
    own.waiters += 1;
    const result = own.result.finally(() => undefined);
    this.pump();
    if (!wanted) return result;
    return new Promise<T | null>((resolve) => {
      const leave = () => {
        own.waiters -= 1;
        if (own.waiters === 0) this.drop(own);
        resolve(null);
      };
      wanted.addEventListener("abort", leave, { once: true });
      void result.then((value) => {
        wanted.removeEventListener("abort", leave);
        resolve(value);
      });
    });
  }

  /** Drops or stops every run that is no longer worth doing (another map is on screen, the engine closed). */
  prune(): void {
    for (const run of [...this.runs.values()]) if (!run.stillWanted()) this.drop(run);
  }

  /** Stops everything. */
  clear(): void {
    for (const run of [...this.runs.values()]) this.drop(run);
  }

  /** Whether the run for `key` waits for a slot, is under way, or does not exist. */
  stateOf(key: string): "queued" | "running" | undefined {
    const run = this.runs.get(key);
    if (!run) return undefined;
    return this.waiting.includes(run) ? "queued" : "running";
  }

  /** How many runs are started and how many wait for a slot, for tests and logs. */
  get size(): { running: number; queued: number } {
    return { running: this.active, queued: this.waiting.length };
  }

  private drop(run: Run<T>): void {
    const at = this.waiting.indexOf(run);
    if (at >= 0) {
      this.waiting.splice(at, 1);
      this.forget(run);
      run.settle(null);
      return;
    }
    // A run being stopped is nobody's: a new request for the same key starts afresh.
    this.forget(run);
    run.controller.abort(new Error("Nobody waits for this explanation any more."));
  }

  private forget(run: Run<T>): void {
    if (this.runs.get(run.key) === run) this.runs.delete(run.key);
  }

  private pump(): void {
    while (this.active < this.maxRunning && this.waiting.length > 0) {
      const run = this.waiting.shift()!;
      if (!run.stillWanted()) {
        this.forget(run);
        run.settle(null);
        continue;
      }
      this.active += 1;
      void run
        .work(run.controller.signal)
        .catch(() => null)
        .then((value) => run.settle(run.controller.signal.aborted ? null : value))
        .finally(() => {
          this.active -= 1;
          this.forget(run);
          this.pump();
        });
    }
  }
}

class Run<T> {
  readonly controller = new AbortController();
  readonly result: Promise<T | null>;
  waiters = 0;
  settle!: (value: T | null) => void;

  constructor(
    readonly key: string,
    readonly work: (signal: AbortSignal) => Promise<T | null>,
    readonly stillWanted: () => boolean
  ) {
    this.result = new Promise<T | null>((resolve) => (this.settle = resolve));
  }
}
