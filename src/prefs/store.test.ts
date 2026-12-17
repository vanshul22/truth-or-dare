import { describe, expect, it, vi } from "vitest";
import { MOTION, PREFS_CHANNEL, PREFS_STORAGE_KEY, THEME } from "../theme/constants";
import { createPrefsStore, type PrefsChannel, type PrefsEnvironment, type PrefsStorage } from "./store";

function memoryStorage(initial?: string): PrefsStorage & { data: Map<string, string> } {
  const data = new Map<string, string>(initial === undefined ? [] : [[PREFS_STORAGE_KEY, initial]]);
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
}

/** Two tabs: each gets its own channel object, and a message from one reaches the other. */
function channelPair() {
  const members: FakeChannel[] = [];
  class FakeChannel implements PrefsChannel {
    onmessage: PrefsChannel["onmessage"] = null;
    closed = false;
    constructor() {
      members.push(this);
    }
    postMessage(message: unknown) {
      for (const other of members) if (other !== this && !other.closed) other.onmessage?.({ data: message });
    }
    close() {
      this.closed = true;
    }
  }
  return { create: (name: string) => (name === PREFS_CHANNEL ? new FakeChannel() : new FakeChannel()) as PrefsChannel };
}

const environment = (overrides: Partial<PrefsEnvironment> = {}): PrefsEnvironment => ({
  storage: memoryStorage(),
  createChannel: null,
  prefersReducedMotion: false,
  ...overrides,
});

describe("createPrefsStore", () => {
  it("starts from defaults and from the device's motion setting", () => {
    expect(createPrefsStore(environment()).getState().theme).toBe(THEME.NEON);
    expect(createPrefsStore(environment({ prefersReducedMotion: true })).getState().motion).toBe(MOTION.REDUCED);
  });

  it("loads what was saved, and ignores corrupt data", () => {
    const saved = JSON.stringify({ theme: THEME.PLAYFUL, motion: MOTION.OFF });
    const store = createPrefsStore(environment({ storage: memoryStorage(saved) }));
    expect(store.getState()).toMatchObject({ theme: THEME.PLAYFUL, motion: MOTION.OFF });
    expect(createPrefsStore(environment({ storage: memoryStorage("{broken") })).getState().theme).toBe(THEME.NEON);
  });

  it("saves every change and notifies subscribers once", () => {
    const storage = memoryStorage();
    const store = createPrefsStore(environment({ storage }));
    const listener = vi.fn();
    store.subscribe(listener);
    store.set({ theme: THEME.CLASSIC });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(JSON.parse(storage.data.get(PREFS_STORAGE_KEY) ?? "{}")).toMatchObject({ theme: THEME.CLASSIC });
  });

  it("does nothing for a change that changes nothing", () => {
    const store = createPrefsStore(environment());
    const listener = vi.fn();
    store.subscribe(listener);
    store.set({ theme: THEME.NEON });
    expect(listener).not.toHaveBeenCalled();
  });

  it("refuses invalid values and keeps the old one", () => {
    const store = createPrefsStore(environment());
    store.set({ theme: "hacker" as never, volume: 1000 });
    expect(store.getState().theme).toBe(THEME.NEON);
    expect(store.getState().volume).toBe(70);
  });

  it("stops notifying after unsubscribe", () => {
    const store = createPrefsStore(environment());
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    unsubscribe();
    store.set({ theme: THEME.RETRO });
    expect(listener).not.toHaveBeenCalled();
  });

  it("resets to defaults", () => {
    const store = createPrefsStore(environment());
    store.set({ theme: THEME.RETRO, sound: false });
    store.reset();
    expect(store.getState()).toMatchObject({ theme: THEME.NEON, sound: true });
  });

  it("keeps working when storage is missing or throws", () => {
    const throwing: PrefsStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    for (const storage of [null, throwing]) {
      const store = createPrefsStore(environment({ storage }));
      store.set({ theme: THEME.BUBBLE });
      expect(store.getState().theme).toBe(THEME.BUBBLE);
    }
  });

  describe("across tabs", () => {
    it("shows a change made in one tab in the other, without echoing or saving twice", () => {
      const { create } = channelPair();
      const storageA = memoryStorage();
      const storageB = memoryStorage();
      const a = createPrefsStore(environment({ storage: storageA, createChannel: create }));
      const b = createPrefsStore(environment({ storage: storageB, createChannel: create }));
      const listenerB = vi.fn();
      b.subscribe(listenerB);

      a.set({ theme: THEME.MINIMAL, volume: 20 });

      expect(b.getState()).toMatchObject({ theme: THEME.MINIMAL, volume: 20 });
      expect(listenerB).toHaveBeenCalledTimes(1);
      expect(storageB.data.has(PREFS_STORAGE_KEY)).toBe(false); // the other tab already saved it
    });

    it("ignores a malformed message and a message that changes nothing", () => {
      const { create } = channelPair();
      const a = createPrefsStore(environment({ createChannel: create }));
      const b = createPrefsStore(environment({ createChannel: create }));
      const listener = vi.fn();
      a.subscribe(listener);
      const raw = create(PREFS_CHANNEL);
      raw.postMessage("garbage");
      raw.postMessage(a.getState());
      b.set({ theme: THEME.NEON });
      expect(listener).not.toHaveBeenCalled();
    });

    it("stops listening after dispose", () => {
      const { create } = channelPair();
      const a = createPrefsStore(environment({ createChannel: create }));
      const b = createPrefsStore(environment({ createChannel: create }));
      b.dispose();
      a.set({ theme: THEME.RETRO });
      expect(b.getState().theme).toBe(THEME.NEON);
    });

    it("works when the channel cannot be created or has been closed", () => {
      const throwingCreate = () => {
        throw new Error("unsupported");
      };
      const store = createPrefsStore(environment({ createChannel: throwingCreate }));
      store.set({ theme: THEME.CLASSIC });
      expect(store.getState().theme).toBe(THEME.CLASSIC);

      const broken: PrefsChannel = {
        onmessage: null,
        postMessage: () => {
          throw new Error("closed");
        },
        close: () => {
          throw new Error("closed");
        },
      };
      const other = createPrefsStore(environment({ createChannel: () => broken }));
      other.set({ theme: THEME.BUBBLE });
      expect(other.getState().theme).toBe(THEME.BUBBLE);
      expect(() => other.dispose()).not.toThrow();
    });
  });
});
