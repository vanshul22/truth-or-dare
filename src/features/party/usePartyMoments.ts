"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { usePrefs } from "@/prefs/usePrefs";
import { ROOM_STATUS, type RoomStatus } from "../../../shared/game/enums";
import { FANFARE, playTune, START_TUNE, unlockSound } from "./fanfare";

/** Vibration patterns in milliseconds: on, off, on… */
export const BUZZ = { PICKED: [300, 100, 300], GAME_OVER: [120, 80, 120, 80, 300] } as const;

/** iPhones have no vibration for websites at all. */
export const canVibrate = (): boolean => typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

/** A browser refuses, with a console error, to vibrate a page that has not been tapped (a reload mid-spin). */
function buzz(pattern: readonly number[]): void {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  if (canVibrate()) navigator.vibrate([...pattern]);
}

/** Lets the first tap or key press on this screen allow sound for later. */
export function useSoundUnlock(): void {
  useEffect(() => {
    const events = ["pointerup", "keydown"] as const;
    for (const name of events) window.addEventListener(name, unlockSound);
    return () => {
      for (const name of events) window.removeEventListener(name, unlockSound);
    };
  }, []);
}

/** The short call when a game starts in front of you. `starting` is read once, so a later turn never replays it. */
export function useStartSound(starting: boolean): void {
  const { prefs } = usePrefs();
  const played = useRef(false);
  const play = useEffectEvent(() => {
    if (played.current) return;
    played.current = true;
    if (prefs.sound) void playTune(START_TUNE, prefs.volume);
  });

  useEffect(() => {
    if (starting) play();
  }, [starting]);
}

/**
 * The tune and the buzz when a game ends in front of you, and a buzz when you are picked (on a shared phone,
 * when anyone is: it is the phone in their hand). A reload on the
 * results stays quiet: only the change into "ended" counts.
 */
export function usePartyMoments(status: RoomStatus, me: string | null, shared: boolean) {
  const { prefs } = usePrefs();
  const previous = useRef(status);
  const celebrate = useEffectEvent(() => {
    if (prefs.sound) void playTune(FANFARE, prefs.volume);
    if (prefs.haptics) buzz(BUZZ.GAME_OVER);
  });

  useEffect(() => {
    const before = previous.current;
    previous.current = status;
    if (before !== status && status === ROOM_STATUS.ENDED) celebrate();
  }, [status]);

  return {
    onPicked(playerId: string): void {
      if (prefs.haptics && (shared || playerId === me)) buzz(BUZZ.PICKED);
    },
  };
}
