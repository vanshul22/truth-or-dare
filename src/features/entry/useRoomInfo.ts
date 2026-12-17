"use client";

import { useEffect, useState } from "react";
import { publicEnv } from "@/config/env";
import type { RoomInfoResponse } from "../../../shared/protocol/rooms";
import { createRoomsApi, type ApiFailure, type ApiResult } from "./api";

export const LOOKUP_PHASE = { IDLE: "idle", LOADING: "loading", READY: "ready", FAILED: "failed" } as const;

export type RoomLookup =
  | { phase: typeof LOOKUP_PHASE.IDLE }
  | { phase: typeof LOOKUP_PHASE.LOADING }
  | { phase: typeof LOOKUP_PHASE.READY; info: RoomInfoResponse }
  | { phase: typeof LOOKUP_PHASE.FAILED; failure: ApiFailure };

type Answer = { code: string; attempt: number; result: ApiResult<RoomInfoResponse> };

/**
 * Looks a room up by code. "Loading" is worked out from what has arrived (no state is set before the
 * request), so changing the code or bumping `attempt` simply shows loading until the new answer lands.
 */
export function useRoomInfo(code: string | null, attempt = 0): RoomLookup {
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    void createRoomsApi(publicEnv.realtimeUrl)
      .roomInfo(code)
      .then((result) => {
        if (!cancelled) setAnswer({ code, attempt, result });
      });
    return () => {
      cancelled = true;
    };
  }, [code, attempt]);

  if (!code) return { phase: LOOKUP_PHASE.IDLE };
  if (!answer || answer.code !== code || answer.attempt !== attempt) return { phase: LOOKUP_PHASE.LOADING };
  return answer.result.ok ? { phase: LOOKUP_PHASE.READY, info: answer.result.data } : { phase: LOOKUP_PHASE.FAILED, failure: answer.result.failure };
}
