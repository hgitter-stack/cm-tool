import { apiDelete, apiPut, seg } from './api';

/**
 * Sends changed state values to /api/state, bundled: many writes of one key within `delayMs` become one request,
 * and requests run one after another. Pending values are sent with keepalive when the page closes.
 */
export class StateSync {
  private pending = new Map<string, unknown>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly delayMs = 300) {
    globalThis.addEventListener?.('pagehide', () => this.flushOnClose());
  }

  readonly send = (key: string, value: unknown): void => {
    this.pending.set(key, value);
    this.timer ??= setTimeout(() => void this.flush(), this.delayMs);
  };

  /** Sends everything pending now; resolves when the server has it. */
  flush(): Promise<unknown> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const batch = [...this.pending];
    this.pending.clear();
    this.queue = this.queue.then(() =>
      Promise.all(
        batch.map(([key, value]) =>
          (value === undefined ? apiDelete(`/state/${seg(key)}`) : apiPut(`/state/${seg(key)}`, { key, value })).catch((e) =>
            console.warn(`Einstellung ${key} konnte nicht gespeichert werden`, e),
          ),
        ),
      ),
    );
    return this.queue;
  }

  private flushOnClose(): void {
    for (const [key, value] of this.pending) {
      const init: RequestInit =
        value === undefined
          ? { method: 'DELETE', keepalive: true }
          : { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value }) };
      void fetch(`/api/state/${seg(key)}`, init).catch(() => undefined);
    }
    this.pending.clear();
  }
}
