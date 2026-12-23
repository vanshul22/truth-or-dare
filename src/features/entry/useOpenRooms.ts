"use client";

import { useCallback, useEffect, useState } from "react";
import { publicEnv } from "@/config/env";
import { LISTING_REFRESH_MS, type PublicRoomEntry } from "../../../shared/protocol/public-rooms";
import { createRoomsApi, type ApiFailure } from "./api";

export const OPEN_ROOMS_PHASE = { LOADING: "loading", READY: "ready", FAILED: "failed" } as const;

export type OpenRoomsState =
  | { phase: typeof OPEN_ROOMS_PHASE.LOADING }
  | { phase: typeof OPEN_ROOMS_PHASE.READY; rooms: PublicRoomEntry[] }
  | { phase: typeof OPEN_ROOMS_PHASE.FAILED; failure: ApiFailure };

/**
 * The open rooms, asked for when the list is shown and again every few seconds while the page is visible
 * (a room fills up or closes while people are looking). A failed refresh keeps the last list on screen.
 */
export function useOpenRooms(active: boolean): { state: OpenRoomsState; refresh: () => void } {
  const [state, setState] = useState<OpenRoomsState>({ phase: OPEN_ROOMS_PHASE.LOADING });
  const [round, setRound] = useState(0);
  const refresh = useCallback(() => setRound((value) => value + 1), []);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void createRoomsApi(publicEnv.realtimeUrl)
      .openRooms()
      .then((result) => {
        if (cancelled) return;
        if (result.ok) setState({ phase: OPEN_ROOMS_PHASE.READY, rooms: result.data.rooms });
        else setState((previous) => (previous.phase === OPEN_ROOMS_PHASE.READY ? previous : { phase: OPEN_ROOMS_PHASE.FAILED, failure: result.failure }));
      });
    return () => {
      cancelled = true;
    };
  }, [active, round]);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      if (!document.hidden) setRound((value) => value + 1);
    }, LISTING_REFRESH_MS);
    return () => clearInterval(timer);
  }, [active]);

  return { state, refresh };
}
