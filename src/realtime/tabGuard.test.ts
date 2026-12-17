import { describe, expect, it } from "vitest";
import { createHarness } from "./testing";
import { ELECTION_WAIT_MS, lockName, TAB_STATE, TabGuard, type ChannelLike, type LockManagerLike } from "./tabGuard";

/** A small model of `navigator.locks`: exclusive locks, a waiting queue, `ifAvailable`, `steal` and abort signals. */
class FakeLocks implements LockManagerLike {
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

function abortError(): Error {
  const error = new Error("aborted");
  error.name = "AbortError";
  return error;
}

const settle = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

class Hub {
  private channels = new Set<FakeChannel>();
  join(name: string): ChannelLike {
    const channel = new FakeChannel(this, name);
    this.channels.add(channel);
    return channel;
  }
  deliver(from: FakeChannel, name: string, data: unknown) {
    for (const channel of this.channels) if (channel !== from && channel.name === name) channel.onmessage?.({ data });
  }
  drop(channel: FakeChannel) {
    this.channels.delete(channel);
  }
}
class FakeChannel implements ChannelLike {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  constructor(
    private readonly hub: Hub,
    readonly name: string,
  ) {}
  postMessage(message: unknown) {
    this.hub.deliver(this, this.name, message);
  }
  close() {
    this.hub.drop(this);
  }
}

const CODE = "K7M2QX";

describe("tab guard with Web Locks", () => {
  function tabs(count: number) {
    const harness = createHarness();
    const locks = new FakeLocks();
    const guards = Array.from({ length: count }, (_, index) => new TabGuard(CODE, { locks, createChannel: null, tabId: `tab${index}`, setTimer: harness.deps.setTimer, clearTimer: harness.deps.clearTimer }));
    return { guards, locks };
  }

  it("lets the first tab connect and tells the second one to wait", async () => {
    const { guards } = tabs(2);
    guards[0]?.start();
    await settle();
    guards[1]?.start();
    await settle();
    expect(guards[0]?.getState().state).toBe(TAB_STATE.ACTIVE);
    expect(guards[1]?.getState().state).toBe(TAB_STATE.OTHER_TAB);
  });

  it("uses a lock per room", () => {
    expect(lockName(CODE)).not.toBe(lockName("ZZZZZZ"));
  });

  it("'Use here' moves the connection to the new tab and sends the old one to the waiting screen", async () => {
    const { guards } = tabs(2);
    guards[0]?.start();
    await settle();
    guards[1]?.start();
    await settle();
    guards[1]?.takeOver();
    await settle();
    expect(guards[1]?.getState().state).toBe(TAB_STATE.ACTIVE);
    expect(guards[0]?.getState().state).toBe(TAB_STATE.OTHER_TAB);
    // And the old tab can take it back.
    guards[0]?.takeOver();
    await settle();
    expect(guards[0]?.getState().state).toBe(TAB_STATE.ACTIVE);
    expect(guards[1]?.getState().state).toBe(TAB_STATE.OTHER_TAB);
  });

  it("promotes a waiting tab when the active one closes", async () => {
    const { guards } = tabs(2);
    guards[0]?.start();
    await settle();
    guards[1]?.start();
    await settle();
    guards[0]?.stop();
    await settle();
    expect(guards[1]?.getState().state).toBe(TAB_STATE.ACTIVE);
  });

  it("does not promote a tab that has stopped waiting", async () => {
    const { guards } = tabs(3);
    for (const guard of guards) {
      guard.start();
      await settle();
    }
    guards[1]?.stop();
    guards[0]?.stop();
    await settle();
    expect(guards[2]?.getState().state).toBe(TAB_STATE.ACTIVE);
    expect(guards[1]?.getState().state).not.toBe(TAB_STATE.ACTIVE);
  });

  it("keeps different rooms apart", async () => {
    const harness = createHarness();
    const locks = new FakeLocks();
    const make = (code: string) => new TabGuard(code, { locks, createChannel: null, tabId: code, setTimer: harness.deps.setTimer, clearTimer: harness.deps.clearTimer });
    const a = make("AAAAAA");
    const b = make("BBBBBB");
    a.start();
    b.start();
    await settle();
    expect(a.getState().state).toBe(TAB_STATE.ACTIVE);
    expect(b.getState().state).toBe(TAB_STATE.ACTIVE);
  });
});

describe("tab guard without Web Locks", () => {
  function tabs(count: number) {
    const harness = createHarness();
    const hub = new Hub();
    const guards = Array.from({ length: count }, (_, index) => new TabGuard(CODE, { locks: null, createChannel: (name) => hub.join(name), tabId: `tab${index}`, setTimer: harness.deps.setTimer, clearTimer: harness.deps.clearTimer }));
    return { guards, harness };
  }

  it("makes the first tab active after a short wait and the second one waits", () => {
    const { guards, harness } = tabs(2);
    guards[0]?.start();
    expect(guards[0]?.getState().state).toBe(TAB_STATE.STARTING);
    harness.advance(ELECTION_WAIT_MS);
    expect(guards[0]?.getState().state).toBe(TAB_STATE.ACTIVE);
    guards[1]?.start();
    expect(guards[1]?.getState().state).toBe(TAB_STATE.OTHER_TAB);
  });

  it("'Use here' switches the active tab", () => {
    const { guards, harness } = tabs(2);
    guards[0]?.start();
    harness.advance(ELECTION_WAIT_MS);
    guards[1]?.start();
    guards[1]?.takeOver();
    expect(guards[1]?.getState().state).toBe(TAB_STATE.ACTIVE);
    expect(guards[0]?.getState().state).toBe(TAB_STATE.OTHER_TAB);
  });

  it("hands over when the active tab closes", () => {
    const { guards, harness } = tabs(2);
    guards[0]?.start();
    harness.advance(ELECTION_WAIT_MS);
    guards[1]?.start();
    guards[0]?.stop();
    harness.advance(ELECTION_WAIT_MS);
    expect(guards[1]?.getState().state).toBe(TAB_STATE.ACTIVE);
  });
});

describe("tab guard with neither", () => {
  it("is simply active (the server still keeps one live socket per player)", () => {
    const harness = createHarness();
    const guard = new TabGuard(CODE, { locks: null, createChannel: null, tabId: "t", setTimer: harness.deps.setTimer, clearTimer: harness.deps.clearTimer });
    guard.start();
    expect(guard.getState().state).toBe(TAB_STATE.ACTIVE);
  });
});
