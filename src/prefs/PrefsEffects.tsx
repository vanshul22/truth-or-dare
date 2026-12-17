"use client";

import { useEffect } from "react";
import { applyPrefs } from "./apply";
import { getPrefsStore } from "./usePrefs";

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Keeps `<html>` in step with preferences: this tab's changes, other tabs' changes and the device's light/dark switch. */
export function PrefsEffects() {
  useEffect(() => {
    const store = getPrefsStore();
    const media = window.matchMedia(DARK_QUERY);
    const apply = () => applyPrefs(document.documentElement, store.getState(), media.matches);
    apply();
    const unsubscribe = store.subscribe(apply);
    media.addEventListener("change", apply);
    return () => {
      unsubscribe();
      media.removeEventListener("change", apply);
    };
  }, []);
  return null;
}
