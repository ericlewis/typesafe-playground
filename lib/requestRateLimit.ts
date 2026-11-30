/** Playground policy, not a TypeSafe plan allowance. */
export const REQUEST_POLICY = {
  intervalMs: 1200,
  maxQueued: 20,
  requestsPerWindow: 60,
  windowMs: 60_000,
  maxConcurrent: 2,
} as const;

export class RequestQueue {
  private nextStart = 0;
  private active = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private jobs: Array<{ run: () => void; cancel: () => void }> = [];
  private maxConcurrent = REQUEST_POLICY.maxConcurrent as number;
  private maxQueued = REQUEST_POLICY.maxQueued as number;
  constructor(
    private changed: () => void = () => {},
    private intervalMs = REQUEST_POLICY.intervalMs as number,
  ) {}
  setPolicy(policy: {
    intervalMs?: number;
    maxConcurrent?: number;
    maxQueued?: number;
  }) {
    if (policy.intervalMs !== undefined) {
      this.intervalMs = policy.intervalMs;
      if (this.intervalMs <= 0) this.nextStart = 0;
    }
    if (policy.maxConcurrent !== undefined)
      this.maxConcurrent = policy.maxConcurrent;
    if (policy.maxQueued !== undefined) this.maxQueued = policy.maxQueued;
    this.pump();
  }
  status() {
    return {
      queued: this.jobs.length,
      active: this.active,
      nextStart: this.nextStart,
    };
  }
  run<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted)
      return Promise.reject(signal.reason ?? new Error("Request cancelled."));
    if (this.jobs.length >= this.maxQueued)
      return Promise.reject(
        new Error(
          `Playground queue is full (${this.maxQueued} waiting requests). Wait for it to drain before running again. Nothing was sent to TypeSafe.`,
        ),
      );
    return new Promise<T>((resolve, reject) => {
      const cleanup = () => signal?.removeEventListener("abort", job.cancel);
      const job = {
        cancel: () => {
          const index = this.jobs.indexOf(job);
          if (index < 0) return;
          this.jobs.splice(index, 1);
          cleanup();
          reject(signal?.reason ?? new Error("Request cancelled."));
          this.pump();
        },
        run: () => {
          cleanup();
          this.active++;
          this.nextStart =
            this.intervalMs > 0 ? Date.now() + this.intervalMs : 0;
          this.changed();
          Promise.resolve()
            .then(task)
            .then(resolve, reject)
            .finally(() => {
              this.active--;
              this.pump();
            });
        },
      };
      this.jobs.push(job);
      signal?.addEventListener("abort", job.cancel, { once: true });
      this.pump();
    });
  }
  private pump() {
    clearTimeout(this.timer);
    while (this.jobs.length && this.active < this.maxConcurrent) {
      const delay = this.nextStart - Date.now();
      if (delay > 0) {
        this.timer = setTimeout(() => this.pump(), delay);
        break;
      }
      this.jobs.shift()!.run();
    }
    this.changed();
  }
}
