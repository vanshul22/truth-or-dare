import type { ClientDeps, SocketLike } from "./roomClient";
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
