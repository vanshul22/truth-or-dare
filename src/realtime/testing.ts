import type { ClientDeps, SocketLike } from "./roomClient";
import type { LockManagerLike } from "./tabGuard";
import { SOCKET_OPEN } from "./constants";

/** Test doubles for the room client: a scripted socket and a clock that only moves when told to. */

export class FakeSocket implements SocketLike {
  readyState = 0;
  sent: string[] = [];
  closedWith: number | null = null;
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  constructor(readonly url: string) {}

  send(data: string): void {
    this.sent.push(data);
  }

  close(code?: number): void {
    this.closedWith = code ?? null;
    this.readyState = 3;
  }

  /** Test helpers. */
  open(): void {
    this.readyState = SOCKET_OPEN;
    this.onopen?.({});
  }

  receive(message: unknown): void {
    this.onmessage?.({ data: typeof message === "string" ? message : JSON.stringify(message) });
  }

  drop(code: number): void {
    this.readyState = 3;
    this.onclose?.({ code });
  }

  frames(): Array<Record<string, unknown>> {
    return this.sent.filter((text) => text.startsWith("{")).map((text) => JSON.parse(text) as Record<string, unknown>);
  }
}

export type Harness = {
  deps: ClientDeps;
  sockets: FakeSocket[];
  /** The newest socket. */
  readonly socket: FakeSocket;
  advance(ms: number): void;
  readonly now: number;
  setRandom(value: number): void;
};

export function createHarness(start = 1_000_000): Harness {
  let now = start;
  let nextId = 1;
  let random = 0.5;
  const timers = new Map<number, { at: number; callback: () => void }>();
  const sockets: FakeSocket[] = [];

  const deps: ClientDeps = {
    createSocket: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
    now: () => now,
    setTimer: (callback, ms) => {
      const id = nextId++;
      timers.set(id, { at: now + ms, callback });
      return id;
    },
    clearTimer: (handle) => {
      timers.delete(handle as number);
    },
    random: () => random,
  };

  return {
    deps,
    sockets,
    get socket() {
      const last = sockets[sockets.length - 1];
      if (!last) throw new Error("no socket has been created yet");
      return last;
    },
    get now() {
      return now;
    },
    setRandom: (value) => {
      random = value;
    },
    advance(ms) {
      const target = now + ms;
      for (;;) {
        let nextKey: number | null = null;
        let nextAt = Number.POSITIVE_INFINITY;
        for (const [key, timer] of timers) {
          if (timer.at <= target && timer.at < nextAt) {
            nextAt = timer.at;
            nextKey = key;
          }
        }
        if (nextKey === null) break;
        const timer = timers.get(nextKey);
        timers.delete(nextKey);
        now = Math.max(now, nextAt);
        timer?.callback();
      }
      now = target;
    },
  };
}

/** A small model of `navigator.locks`: exclusive locks, a waiting queue, `ifAvailable`, `steal` and abort signals. */
export class FakeLocks implements LockManagerLike {
  private holders = new Map<string, { fail: (error: Error) => void }>();
  private queues = new Map<string, Array<() => void>>();

  request(name: string, options: { ifAvailable?: boolean; steal?: boolean; signal?: AbortSignal }, callback: (lock: unknown) => unknown): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const grant = () => {
        const entry = { fail: reject };
        this.holders.set(name, entry);
        // The lock is released when the callback's promise settles, as in the real API.
        const release = () => {
          if (this.holders.get(name) !== entry) return; // it was stolen meanwhile
          this.holders.delete(name);
          this.queues.get(name)?.shift()?.();
        };
        Promise.resolve(callback({ name })).then(
          (value) => {
            resolve(value);
            release();
          },
          (error: unknown) => {
            reject(error);
            release();
          },
        );
      };
      const taken = this.holders.has(name);
      if (options.ifAvailable) {
        if (taken) resolve(callback(null));
        else grant();
      } else if (options.steal) {
        this.holders.get(name)?.fail(abortError());
        this.holders.delete(name);
        grant();
      } else if (!taken) {
        grant();
      } else {
        const queue = this.queues.get(name) ?? [];
        queue.push(grant);
        this.queues.set(name, queue);
        options.signal?.addEventListener("abort", () => {
          this.queues.set(name, (this.queues.get(name) ?? []).filter((entry) => entry !== grant));
          reject(abortError());
        });
      }
    });
  }
}

export function abortError(): Error {
  const error = new Error("aborted");
  error.name = "AbortError";
  return error;
}

/** Lets queued promise callbacks run. */
export const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};
