import { Emitter } from "./emitter";

/*
 * One tab per browser may hold a room's live connection (PROJECT.md §10, ADR-013). Without this, a
 * second tab of the same browser could act as the same player, or fight the first for the seat.
 *
 * With the Web Locks API the tab that holds the lock `tod:room:<code>` is the active one. Other tabs
 * wait in the lock queue, so when the active tab closes the next one is promoted automatically, and
 * "Use here" steals the lock, which makes the old tab's request fail and shows it the "other tab" screen.
 * Browsers without Web Locks fall back to a BroadcastChannel election. If neither exists, every tab is active,
 * and the server still allows only one live socket per player (a newer connection replaces the older one).
 */

export const TAB_STATE = {
  /** Finding out whether another tab is active. */
  STARTING: "starting",
  /** This tab may connect. */
  ACTIVE: "active",
  /** Another tab of this browser is active; offer "Use here". */
  OTHER_TAB: "otherTab",
} as const;
export type TabState = (typeof TAB_STATE)[keyof typeof TAB_STATE];

/** The part of `navigator.locks` this guard uses. */
export type LockManagerLike = {
  request(
    name: string,
    options: { ifAvailable?: boolean; steal?: boolean; signal?: AbortSignal },
    callback: (lock: unknown) => unknown,
  ): Promise<unknown>;
};

/** The part of `BroadcastChannel` this guard uses. */
export type ChannelLike = {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  close(): void;
};

export type TabGuardDeps = {
  locks: LockManagerLike | null;
  createChannel: ((name: string) => ChannelLike) | null;
  tabId: string;
  setTimer(callback: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
};

export const lockName = (code: string): string => `tod:room:${code}`;
export const channelName = (code: string): string => `tod:tab:${code}`;

const CHANNEL_MESSAGE = { PROBE: "probe", ACTIVE: "active", TAKEOVER: "takeover", RELEASED: "released" } as const;
/** How long a tab waits for an answer before deciding nobody else is active (fallback mode only). */
export const ELECTION_WAIT_MS = 250;

type Message = { type: (typeof CHANNEL_MESSAGE)[keyof typeof CHANNEL_MESSAGE]; from: string };

function parseMessage(value: unknown): Message | null {
  if (typeof value !== "object" || value === null) return null;
  const { type, from } = value as Record<string, unknown>;
  const known = Object.values(CHANNEL_MESSAGE) as unknown[];
  return known.includes(type) && typeof from === "string" ? (value as Message) : null;
}

/** `DOMException.name` of a lock request that was aborted or stolen. */
const ABORT_ERROR = "AbortError";
const isAbort = (error: unknown): boolean => typeof error === "object" && error !== null && (error as { name?: unknown }).name === ABORT_ERROR;

export class TabGuard extends Emitter<{ state: TabState }> {
  private stopped = true;
  private release: (() => void) | null = null;
  private waiting: AbortController | null = null;
  private channel: ChannelLike | null = null;
  private electionTimer: unknown = null;

  constructor(
    private readonly code: string,
    private readonly deps: TabGuardDeps,
  ) {
    super({ state: TAB_STATE.STARTING });
  }

  start(): void {
    this.stopped = false;
    this.set({ state: TAB_STATE.STARTING });
    if (this.deps.locks !== null) this.tryLock(this.deps.locks);
    else if (this.deps.createChannel !== null) this.startElection(this.deps.createChannel);
    else this.set({ state: TAB_STATE.ACTIVE });
  }

  stop(): void {
    this.stopped = true;
    this.waiting?.abort();
    this.waiting = null;
    this.release?.();
    this.release = null;
    if (this.electionTimer !== null) this.deps.clearTimer(this.electionTimer);
    this.electionTimer = null;
    if (this.channel !== null) {
      // Stop listening first: the "released" message makes the others probe, and this tab must not answer.
      this.channel.onmessage = null;
      if (this.state.state === TAB_STATE.ACTIVE) this.channel.postMessage({ type: CHANNEL_MESSAGE.RELEASED, from: this.deps.tabId } satisfies Message);
      this.channel.close();
      this.channel = null;
    }
  }

  /** "Use here": this tab becomes the active one and the other tab is shown the other-tab screen. */
  takeOver(): void {
    if (this.stopped) return;
    if (this.deps.locks !== null) {
      this.waiting?.abort();
      this.waiting = null;
      this.holdLock(this.deps.locks, { steal: true });
    } else if (this.channel !== null) {
      this.channel.postMessage({ type: CHANNEL_MESSAGE.TAKEOVER, from: this.deps.tabId } satisfies Message);
      this.set({ state: TAB_STATE.ACTIVE });
    }
  }

  // ------------------------------------------------------------------ Web Locks

  private tryLock(locks: LockManagerLike): void {
    void locks
      .request(lockName(this.code), { ifAvailable: true }, (lock) => {
        if (lock === null) {
          this.waitForLock(locks);
          return null;
        }
        return this.hold();
      })
      .catch((error: unknown) => this.onLockLost(locks, error));
  }

  /** Queues behind the active tab, so this tab is promoted when it goes away. */
  private waitForLock(locks: LockManagerLike): void {
    if (this.stopped) return;
    this.set({ state: TAB_STATE.OTHER_TAB });
    const controller = new AbortController();
    this.waiting = controller;
    void locks
      .request(lockName(this.code), { signal: controller.signal }, () => this.hold())
      .catch((error: unknown) => {
        if (!isAbort(error) || !controller.signal.aborted) this.onLockLost(locks, error);
      });
  }

  private holdLock(locks: LockManagerLike, options: { steal: boolean }): void {
    void locks
      .request(lockName(this.code), { steal: options.steal }, () => this.hold())
      .catch((error: unknown) => this.onLockLost(locks, error));
  }

  /** Runs while this tab holds the lock; the lock is kept for as long as the returned promise is pending. */
  private hold(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    this.set({ state: TAB_STATE.ACTIVE });
    return new Promise<void>((resolve) => {
      this.release = resolve;
    });
  }

  /** The lock was stolen by another tab's "Use here": go back to waiting in line. */
  private onLockLost(locks: LockManagerLike, error: unknown): void {
    this.release = null;
    if (this.stopped || !isAbort(error)) return;
    this.waitForLock(locks);
  }

  // ------------------------------------------------------------------ BroadcastChannel fallback

  private startElection(createChannel: (name: string) => ChannelLike): void {
    const channel = createChannel(channelName(this.code));
    this.channel = channel;
    channel.onmessage = (event) => this.onChannelMessage(event.data);
    this.probe();
  }

  private probe(): void {
    if (this.channel === null) return;
    this.set({ state: TAB_STATE.STARTING });
    this.channel.postMessage({ type: CHANNEL_MESSAGE.PROBE, from: this.deps.tabId } satisfies Message);
    this.electionTimer = this.deps.setTimer(() => {
      this.electionTimer = null;
      if (this.state.state === TAB_STATE.STARTING) this.set({ state: TAB_STATE.ACTIVE });
    }, ELECTION_WAIT_MS);
  }

  private onChannelMessage(data: unknown): void {
    const message = parseMessage(data);
    if (message === null || message.from === this.deps.tabId || this.channel === null) return;
    const mine = this.state.state;
    switch (message.type) {
      case CHANNEL_MESSAGE.PROBE:
        if (mine === TAB_STATE.ACTIVE) this.channel.postMessage({ type: CHANNEL_MESSAGE.ACTIVE, from: this.deps.tabId } satisfies Message);
        return;
      case CHANNEL_MESSAGE.ACTIVE:
        if (mine === TAB_STATE.STARTING) {
          if (this.electionTimer !== null) this.deps.clearTimer(this.electionTimer);
          this.electionTimer = null;
          this.set({ state: TAB_STATE.OTHER_TAB });
        }
        return;
      case CHANNEL_MESSAGE.TAKEOVER:
        if (mine !== TAB_STATE.OTHER_TAB) this.set({ state: TAB_STATE.OTHER_TAB });
        return;
      case CHANNEL_MESSAGE.RELEASED:
        // The active tab went away: hold a new election, so one waiting tab is promoted.
        if (mine === TAB_STATE.OTHER_TAB) this.probe();
        return;
    }
  }
}

/** Dependencies for the real browser: Web Locks and BroadcastChannel when they exist. */
export function browserTabGuardDeps(): TabGuardDeps {
  const locks = typeof navigator !== "undefined" && "locks" in navigator ? (navigator.locks as unknown as LockManagerLike) : null;
  const createChannel =
    typeof BroadcastChannel === "undefined" ? null : (name: string): ChannelLike => new BroadcastChannel(name) as unknown as ChannelLike;
  const tabId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2);
  return { locks, createChannel, tabId, setTimer: (callback, ms) => setTimeout(callback, ms), clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>) };
}
