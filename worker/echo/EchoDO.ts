import { DurableObject } from "cloudflare:workers";

/**
 * M0 spike (dev routes only): proves hibernatable WebSockets work end to end
 * and lets us measure the heartbeat auto-response. Replaced by RoomDO in M2.
 */
export class EchoDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered by the runtime without waking the object (no duration charge).
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected a WebSocket upgrade", { status: 426 });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    if (typeof message === "string") {
      ws.send(`echo:${message}`);
    }
    // Binary frames are ignored: the game protocol is JSON text only.
  }

  override webSocketClose(ws: WebSocket, code: number): void {
    // 1005/1006/1015 are reserved and may not be sent in a Close frame.
    const reserved = code === 1005 || code === 1006 || code === 1015;
    ws.close(reserved ? 1000 : code, "closing");
  }
}
