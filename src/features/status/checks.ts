import { healthResponseSchema } from "@shared/protocol/health";

export type CheckResult = { name: string; ok: boolean; detail: string };

const TIMEOUT_MS = 8000;

async function checkHealth(baseUrl: string): Promise<CheckResult> {
  const name = "Realtime server health";
  try {
    const response = await fetch(`${baseUrl}/v1/health`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return { name, ok: false, detail: `HTTP ${response.status}` };
    const body = healthResponseSchema.parse(await response.json());
    return { name, ok: true, detail: `${body.service} (${body.environment}), protocol v${body.protocolVersion}` };
  } catch (error) {
    return { name, ok: false, detail: error instanceof Error ? error.message : "Unknown error" };
  }
}

/** Opens a WebSocket to the dev echo route, checks the echo and the auto-response heartbeat. */
function checkEcho(baseUrl: string): Promise<CheckResult> {
  const name = "WebSocket echo and heartbeat";
  return new Promise((resolve) => {
    const wsUrl = `${baseUrl.replace(/^http/, "ws")}/v1/dev/echo`;
    const seen: string[] = [];
    let settled = false;
    const finish = (ok: boolean, detail: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.close(1000);
      resolve({ name, ok, detail });
    };
    const socket = new WebSocket(wsUrl);
    const timer = setTimeout(() => finish(false, `Timed out. Received: ${JSON.stringify(seen)}`), TIMEOUT_MS);

    socket.onopen = () => {
      socket.send("hello");
      socket.send("ping");
    };
    socket.onmessage = (event) => {
      seen.push(String(event.data));
      if (seen.includes("echo:hello") && seen.includes("pong")) finish(true, "echo:hello and pong received");
    };
    socket.onerror = () => finish(false, "WebSocket error (is the server running and the origin allowed?)");
    socket.onclose = (event) => finish(false, `Closed early (code ${event.code})`);
  });
}

export async function runChecks(baseUrl: string): Promise<CheckResult[]> {
  return Promise.all([checkHealth(baseUrl), checkEcho(baseUrl)]);
}
