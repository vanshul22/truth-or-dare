import { useEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { clearSession, saveSession } from "../../src/features/entry/session";
import { RoomController, type ControllerState } from "../../src/features/room/RoomController";
import { SERVER_URL } from "./config";
import type { Visit } from "./entry";
import { appFetch, clientDeps, deviceId, tabDeps } from "./platform/network";
import { storage } from "./platform/storage";

const APP_ACTIVE = "active";

/** The website's room controller, fed with the phone's network and storage. */
export function useRoom(visit: Visit): { controller: RoomController; state: ControllerState } {
  const [controller] = useState(
    () =>
      new RoomController({
        baseUrl: SERVER_URL,
        code: visit.code,
        deviceId: deviceId(),
        entry: visit.entry,
        session: visit.session,
        persistence: { remember: (session) => void saveSession(storage, session), forget: (code) => clearSession(storage, code), clearIntent: () => {} },
        clientDeps,
        tabDeps,
        fetcher: appFetch,
      }),
  );

  useEffect(() => {
    controller.start();
    // Coming back to the app checks the link at once, as returning to a browser tab does.
    const watch = AppState.addEventListener("change", (next) => controller.notifyVisible(next === APP_ACTIVE));
    return () => {
      watch.remove();
      controller.stop();
    };
  }, [controller]);

  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  return { controller, state };
}
