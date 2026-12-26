import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";
import { createPrefsStore } from "../../src/prefs/store";
import type { Prefs } from "../../src/prefs/schema";
import { MOTION, PREFS_STORAGE_KEY } from "../../src/theme/constants";
import { storage } from "./platform/storage";

/** The website's settings store, kept in the phone's storage. */
export const prefsStore = createPrefsStore({ storage, createChannel: null, prefersReducedMotion: false });

// Someone who asked the phone for less movement starts there, until they choose for themselves.
if (storage.getItem(PREFS_STORAGE_KEY) === null) {
  void AccessibilityInfo.isReduceMotionEnabled().then((still) => {
    if (still) prefsStore.set({ motion: MOTION.REDUCED });
  });
}

export function usePrefs(): { prefs: Prefs; set: (patch: Partial<Prefs>) => void } {
  const prefs = useSyncExternalStore(prefsStore.subscribe, prefsStore.getState, prefsStore.getState);
  return { prefs, set: prefsStore.set };
}
