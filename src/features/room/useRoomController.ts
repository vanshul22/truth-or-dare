"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { publicEnv } from "@/config/env";
import { browserDeps, type Entry } from "@/realtime/roomClient";
import { browserTabGuardDeps } from "@/realtime/tabGuard";
import { currentDeviceId, forgetSeat, rememberSeat, tabStore } from "../entry/browser";
import { dropJoinIntent } from "../entry/join";
import type { RoomSession } from "../entry/session";
import { RoomController, type ControllerState } from "./RoomController";

/**
 * Starts the live connection for a room page and returns what to draw. The controller is created once
 * per page and does nothing until the effect starts it, so rendering twice (React strict mode) is safe.
 */
export function useRoomController(code: string, entry: Entry, session: RoomSession | null): { controller: RoomController; state: ControllerState } {
  const [controller] = useState(
    () =>
      new RoomController({
        baseUrl: publicEnv.realtimeUrl,
        code,
        deviceId: currentDeviceId(),
        entry,
        session,
        persistence: { remember: rememberSeat, forget: forgetSeat, clearIntent: () => dropJoinIntent(tabStore()) },
        clientDeps: browserDeps(),
        tabDeps: browserTabGuardDeps(),
      }),
  );

  useEffect(() => {
    controller.start();
    const onVisibility = () => controller.notifyVisible(!document.hidden);
    const onOnline = () => controller.notifyOnline();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      controller.stop();
    };
  }, [controller]);

  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  return { controller, state };
}
