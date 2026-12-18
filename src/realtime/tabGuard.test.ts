import { describe, expect, it } from "vitest";
import { createHarness, FakeLocks, settle } from "./testing";
import { ELECTION_WAIT_MS, lockName, TAB_STATE, TabGuard, type ChannelLike } from "./tabGuard";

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
