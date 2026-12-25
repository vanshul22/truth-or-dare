import { getRandomValues } from "expo-crypto";
import { createRoomsApi } from "../../../src/features/entry/api";
import { getDeviceId } from "../../../src/features/entry/device";
import type { ClientDeps, SocketLike } from "../../../src/realtime/roomClient";
import type { TabGuardDeps } from "../../../src/realtime/tabGuard";
import { APP_ORIGIN } from "../../../shared/protocol/routes";
import { SERVER_URL } from "../config";
import { storage } from "./storage";

const HEADERS = { Origin: APP_ORIGIN } as const;

/** Every request says it comes from the app; the server refuses origins it does not know. */
export const appFetch: typeof fetch = (input, init) => fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), ...HEADERS } });

export const roomsApi = createRoomsApi(SERVER_URL, appFetch);

/** React Native's WebSocket takes headers as a third argument, which the web's type does not have. */
type NativeSocket = new (url: string, protocols: undefined, options: { headers: Record<string, string> }) => SocketLike;

export const clientDeps: ClientDeps = {
  createSocket: (url) => new (WebSocket as unknown as NativeSocket)(url, undefined, { headers: HEADERS }),
  now: () => Date.now(),
  setTimer: (callback, ms) => setTimeout(callback, ms),
  clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  random: () => Math.random(),
};

/** A phone runs one copy of the app, so there are no other tabs to guard against. */
export const tabDeps: TabGuardDeps = {
  locks: null,
  createChannel: null,
  tabId: "app",
  setTimer: clientDeps.setTimer,
  clearTimer: clientDeps.clearTimer,
};

export const deviceId = () => getDeviceId(storage, (length) => getRandomValues(new Uint8Array(length)));
