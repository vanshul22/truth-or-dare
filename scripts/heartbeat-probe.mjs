// Measures whether heartbeat auto-responses count as Durable Object requests.
//
// Usage:  node scripts/heartbeat-probe.mjs [baseUrl] [pings]
//   baseUrl defaults to a local `pnpm dev:worker` (http://localhost:8787), pings defaults to 2000.
//   The deployed Worker has no dev routes (single production environment), so the
//   billing question can only be measured against a Worker that has them enabled.
//
// Procedure:
//   1. Note the "Requests" metric for the Durable Object in the Cloudflare dashboard
//      (Workers & Pages -> Durable Objects -> the Worker -> Metrics).
//   2. Run this script. It opens ONE WebSocket (1 request) and sends N "ping" frames.
//   3. Wait a few minutes for metrics to update, then compare the increase:
//        ~1            -> auto-responses are NOT billed as requests
//        ~N / 20       -> billed at the 20:1 WebSocket-message ratio
//        ~N            -> billed 1:1
//
// Requires the dev routes (ENABLE_DEV_ROUTES=true) and an allowed Origin.

const MESSAGE = { PING: "ping", PONG: "pong" };
const DEV_ECHO_PATH = "/v1/dev/echo";
const NORMAL_CLOSE = 1000;

const base = process.argv[2] ?? "http://localhost:8787";
const total = Number(process.argv[3] ?? 2000);
const origin = "http://localhost:3000"; // must be in the Worker's ALLOWED_ORIGINS

const url = `${base.replace(/^http/, "ws")}${DEV_ECHO_PATH}`;
const socket = new WebSocket(url, { headers: { Origin: origin } });
let pongs = 0;
let sent = 0;

socket.onopen = () => {
  console.log(`connected to ${url}; sending ${total} pings...`);
  const timer = setInterval(() => {
    if (sent >= total) {
      clearInterval(timer);
      setTimeout(finish, 3000);
      return;
    }
    socket.send(MESSAGE.PING);
    sent += 1;
  }, 25);
};
socket.onmessage = (event) => {
  if (String(event.data) === MESSAGE.PONG) pongs += 1;
};
socket.onerror = () => {
  console.error("WebSocket error (is the dev route enabled and the origin allowed?)");
  process.exit(1);
};

function finish() {
  console.log(`sent ${sent} pings, received ${pongs} pongs at ${new Date().toISOString()}`);
  socket.close(NORMAL_CLOSE);
  setTimeout(() => process.exit(pongs === sent ? 0 : 2), 200);
}
