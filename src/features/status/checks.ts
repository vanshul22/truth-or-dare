import { isHealthResponse } from "@shared/protocol/health-guard";
import { ECHO_MESSAGE, ROUTE, WS_CLOSE, WS_SCHEME } from "@shared/protocol/routes";

/** `SKIPPED` means the check does not apply here (not a failure). */
export const CHECK_STATUS = { PASS: "pass", FAIL: "fail", SKIPPED: "skipped" } as const;
export type CheckStatus = (typeof CHECK_STATUS)[keyof typeof CHECK_STATUS];
export type CheckResult = { name: string; status: CheckStatus; detail: string };

export const CHECK_NAME = {
  HEALTH: "Realtime server health",
  ECHO: "WebSocket echo and heartbeat",
} as const;

const TIMEOUT_MS = 8000;
const HTTP_NOT_FOUND = 404;

async function checkHealth(baseUrl: string): Promise<CheckResult> {
  const name = CHECK_NAME.HEALTH;
  try {
    const response = await fetch(`${baseUrl}${ROUTE.HEALTH}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return { name, status: CHECK_STATUS.FAIL, detail: `HTTP ${response.status}` };
    const body: unknown = await response.json();
    if (!isHealthResponse(body)) throw new Error("The health response was not what this service sends.");
    return { name, status: CHECK_STATUS.PASS, detail: `${body.service}, protocol v${body.protocolVersion}` };
  } catch (error) {
    return { name, status: CHECK_STATUS.FAIL, detail: error instanceof Error ? error.message : "Unknown error" };
  }
}

/**
 * The echo route only exists on a developer machine (ENABLE_DEV_ROUTES on).
 * A plain GET returns 404 when it is off and 426 (upgrade required) when it is on,
 * so we can tell "not available here" apart from "broken" before opening a socket.
 */
async function isEchoRouteEnabled(baseUrl: string): Promise<boolean> {
  try {
    const response = await fetch(`${baseUrl}${ROUTE.DEV_ECHO}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return response.status !== HTTP_NOT_FOUND;
  } catch {
    return true; // network problem: let the WebSocket check report it as a failure
  }
}

/** Opens a WebSocket to the dev echo route, checks the echo and the auto-response heartbeat. */
function openEchoSocket(baseUrl: string, name: string): Promise<CheckResult> {
  return new Promise((resolve) => {
    const wsUrl = `${baseUrl.replace(new RegExp(`^${WS_SCHEME.HTTP}`), WS_SCHEME.WS)}${ROUTE.DEV_ECHO}`;
    const seen: string[] = [];
    let settled = false;
    const finish = (status: CheckStatus, detail: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.close(WS_CLOSE.NORMAL);
      resolve({ name, status, detail });
    };
    const socket = new WebSocket(wsUrl);
    const timer = setTimeout(() => finish(CHECK_STATUS.FAIL, `Timed out. Received: ${JSON.stringify(seen)}`), TIMEOUT_MS);

    socket.onopen = () => {
      socket.send(ECHO_MESSAGE.HELLO);
      socket.send(ECHO_MESSAGE.PING);
    };
    socket.onmessage = (event) => {
      seen.push(String(event.data));
      if (seen.includes(`${ECHO_MESSAGE.REPLY_PREFIX}${ECHO_MESSAGE.HELLO}`) && seen.includes(ECHO_MESSAGE.PONG)) {
        finish(CHECK_STATUS.PASS, "echo:hello and pong received");
      }
    };
    socket.onerror = () => finish(CHECK_STATUS.FAIL, "WebSocket error (is the server running and the origin allowed?)");
    socket.onclose = (event) => finish(CHECK_STATUS.FAIL, `Closed early (code ${event.code})`);
  });
}

async function checkEcho(baseUrl: string): Promise<CheckResult> {
  const name = CHECK_NAME.ECHO;
  if (!(await isEchoRouteEnabled(baseUrl))) {
    return { name, status: CHECK_STATUS.SKIPPED, detail: "Not available in production (dev-only check)." };
  }
  return openEchoSocket(baseUrl, name);
}

export async function runChecks(baseUrl: string): Promise<CheckResult[]> {
  return Promise.all([checkHealth(baseUrl), checkEcho(baseUrl)]);
}
