import { DurableObject } from "cloudflare:workers";
import { ECHO_MESSAGE, WS_CLOSE } from "@shared/protocol/routes";
import { HEADER, HEADER_VALUE, HTTP_STATUS } from "../http";

/** Close codes that are reserved and may not be sent in a Close frame. */
const RESERVED_CLOSE_CODES: readonly number[] = [WS_CLOSE.NO_STATUS, WS_CLOSE.ABNORMAL, WS_CLOSE.TLS_FAILURE];
const CLOSE_REASON = "closing";

/**
 * M0 spike (dev routes only): proves hibernatable WebSockets work end to end
 * and lets us measure the heartbeat auto-response. Replaced by RoomDO in M2.
 */
export class EchoDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered by the runtime without waking the object (no duration charge).
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(ECHO_MESSAGE.PING, ECHO_MESSAGE.PONG));
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get(HEADER.UPGRADE)?.toLowerCase() !== HEADER_VALUE.WEBSOCKET) {
      return new Response("Expected a WebSocket upgrade", { status: HTTP_STATUS.UPGRADE_REQUIRED });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: HTTP_STATUS.SWITCHING_PROTOCOLS, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    if (typeof message === "string") {
      ws.send(`${ECHO_MESSAGE.REPLY_PREFIX}${message}`);
    }
    // Binary frames are ignored: the game protocol is JSON text only.
  }

  override webSocketClose(ws: WebSocket, code: number): void {
    ws.close(RESERVED_CLOSE_CODES.includes(code) ? WS_CLOSE.NORMAL : code, CLOSE_REASON);
  }
}
