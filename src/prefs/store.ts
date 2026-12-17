import { PREFS_CHANNEL, PREFS_STORAGE_KEY } from "../theme/constants";
import { defaultPrefs, parsePrefs, type Prefs } from "./schema";

/** The slice of `Storage` the store uses. */
export interface PrefsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The slice of `BroadcastChannel` the store uses. */
export interface PrefsChannel {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  close(): void;
}

export type PrefsEnvironment = {
  storage: PrefsStorage | null;
  createChannel: ((name: string) => PrefsChannel) | null;
  prefersReducedMotion: boolean;
};

export type PrefsStore = {
  getState(): Prefs;
  subscribe(listener: () => void): () => void;
  set(patch: Partial<Prefs>): void;
  reset(): void;
  dispose(): void;
};

/**
 * Preferences for this device. Persisted to localStorage and mirrored to other tabs over a
 * BroadcastChannel. Every storage and channel call is wrapped: private windows, blocked storage and
 * old browsers must leave the app working with in-memory preferences.
 */
export function createPrefsStore(environment: PrefsEnvironment): PrefsStore {
  const { storage, createChannel, prefersReducedMotion } = environment;
  const defaults = defaultPrefs(prefersReducedMotion);
  const listeners = new Set<() => void>();

  function load(): Prefs {
    try {
      const stored = storage?.getItem(PREFS_STORAGE_KEY);
      return stored ? parsePrefs(JSON.parse(stored), defaults) : defaults;
    } catch {
      return defaults;
    }
  }

  let state = load();
  let channel: PrefsChannel | null = null;
  try {
    channel = createChannel ? createChannel(PREFS_CHANNEL) : null;
  } catch {
    channel = null;
  }

  const emit = () => listeners.forEach((listener) => listener());

  function persist(next: Prefs): void {
    try {
      storage?.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage is full or blocked: keep the in-memory value.
    }
  }

  function commit(next: Prefs): void {
    if (JSON.stringify(next) === JSON.stringify(state)) return;
    state = next;
    persist(next);
    try {
      channel?.postMessage(next);
    } catch {
      // The channel was closed: other tabs will pick the change up on their next load.
    }
    emit();
  }

  if (channel) {
    channel.onmessage = (event) => {
      const incoming = parsePrefs(event.data, state);
      if (JSON.stringify(incoming) === JSON.stringify(state)) return;
      state = incoming; // from another tab: it already saved it, so do not echo or re-save
      emit();
    };
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(patch) {
      commit(parsePrefs({ ...state, ...patch }, state));
    },
    reset() {
      commit(defaults);
    },
    dispose() {
      if (channel) channel.onmessage = null;
      try {
        channel?.close();
      } catch {
        // Already closed.
      }
      listeners.clear();
    },
  };
}
