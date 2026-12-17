"use client";

import { useCallback, useSyncExternalStore } from "react";
import { defaultPrefs, type Prefs } from "./schema";
import { createPrefsStore, type PrefsChannel, type PrefsStorage, type PrefsStore } from "./store";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

let browserStore: PrefsStore | null = null;

/** The one store for this tab, created on first use in the browser. */
export function getPrefsStore(): PrefsStore {
  if (browserStore) return browserStore;
  let storage: PrefsStorage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null; // blocked by the browser: preferences live in memory for this visit
  }
  browserStore = createPrefsStore({
    storage,
    createChannel: typeof BroadcastChannel === "undefined" ? null : (name) => new BroadcastChannel(name) as unknown as PrefsChannel,
    prefersReducedMotion: window.matchMedia(REDUCED_MOTION_QUERY).matches,
  });
  return browserStore;
}

/** What the server and the first client render use, so hydration always matches. */
const SERVER_PREFS = defaultPrefs(false);

const subscribe = (listener: () => void) => getPrefsStore().subscribe(listener);
const getSnapshot = () => getPrefsStore().getState();
const getServerSnapshot = () => SERVER_PREFS;

/** The current preferences, plus a setter. Re-renders when they change here or in another tab. */
export function usePrefs(): { prefs: Prefs; setPrefs: (patch: Partial<Prefs>) => void; resetPrefs: () => void } {
  const prefs = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setPrefs = useCallback((patch: Partial<Prefs>) => getPrefsStore().set(patch), []);
  const resetPrefs = useCallback(() => getPrefsStore().reset(), []);
  return { prefs, setPrefs, resetPrefs };
}
