import { healthResponseSchema } from "@shared/protocol/health";

/** `skipped` means the check does not apply here (not a failure). */
export type CheckStatus = "pass" | "fail" | "skipped";
export type CheckResult = { name: string; status: CheckStatus; detail: string };

const TIMEOUT_MS = 8000;

async function checkHealth(baseUrl: string): Promise<CheckResult> {
  const name = "Realtime server health";
  try {
    const response = await fetch(`${baseUrl}/v1/health`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return { name, status: "fail", detail: `HTTP ${response.status}` };
    const body = healthResponseSchema.parse(await response.json());
    return { name, status: "pass", detail: `${body.service}, protocol v${body.protocolVersion}` };
  } catch (error) {
    return { name, status: "fail", detail: error instanceof Error ? error.message : "Unknown error" };
  }
}

/**
 * The echo route only exists on a developer machine (ENABLE_DEV_ROUTES=true).
 * A plain GET returns 404 when it is off and 426 (upgrade required) when it is on,
 * so we can tell "not available here" apart from "broken" before opening a socket.
 */
async function isEchoRouteEnabled(baseUrl: string): Promise<boolean> {
  try {
    const response = await fetch(`${baseUrl}/v1/dev/echo`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return response.status !== 404;
  } catch {
    return true; // network problem: let the WebSocket check report it as a failure
  }
}

/** Opens a WebSocket to the dev echo route, checks the echo and the auto-response heartbeat. */
function openEchoSocket(baseUrl: string, name: string): Promise<CheckResult> {
  return new Promise((resolve) => {
    const wsUrl = `${baseUrl.replace(/^http/, "ws")}/v1/dev/echo`;
    const seen: string[] = [];
    let settled = false;
    const finish = (status: CheckStatus, detail: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.close(1000);
      resolve({ name, status, detail });
    };
    const socket = new WebSocket(wsUrl);
    const timer = setTimeout(() => finish("fail", `Timed out. Received: ${JSON.stringify(seen)}`), TIMEOUT_MS);

    socket.onopen = () => {
      socket.send("hello");
      socket.send("ping");
    };
    socket.onmessage = (event) => {
      seen.push(String(event.data));
      if (seen.includes("echo:hello") && seen.includes("pong")) finish("pass", "echo:hello and pong received");
    };
    socket.onerror = () => finish("fail", "WebSocket error (is the server running and the origin allowed?)");
    socket.onclose = (event) => finish("fail", `Closed early (code ${event.code})`);
  });
}

async function checkEcho(baseUrl: string): Promise<CheckResult> {
  const name = "WebSocket echo and heartbeat";
  if (!(await isEchoRouteEnabled(baseUrl))) {
    return { name, status: "skipped", detail: "Not available in production (dev-only check)." };
  }
  return openEchoSocket(baseUrl, name);
}

export async function runChecks(baseUrl: string): Promise<CheckResult[]> {
  return Promise.all([checkHealth(baseUrl), checkEcho(baseUrl)]);
}
