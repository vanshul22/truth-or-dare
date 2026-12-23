import { exports } from "cloudflare:workers";
import { ROOM_MODE, type RoomMode } from "@shared/game/enums";
import { CLIENT_MESSAGE, SERVER_MESSAGE, type ServerMessage } from "@shared/protocol/messages";
import type { RoomSnapshot } from "@shared/protocol/snapshot";
import type { CreateRoomResponse } from "@shared/protocol/rooms";
import { roomInfoPath, roomSocketPath, ROUTE } from "@shared/protocol/routes";
import { PROTOCOL_VERSION } from "@shared/protocol/version";
import { HEADER, HEADER_VALUE, HTTP_METHOD } from "../http";

/** Test helpers: drive the real Worker over HTTP and WebSocket, the way the website will. */

export const ORIGIN = "http://localhost:3000";
const BASE = "https://worker.test";

let addressCounter = 0;
/** A different client address per call, so the per-IP creation limit does not cross-contaminate tests. */
export const freshAddress = (): string => `10.${(addressCounter >> 16) & 255}.${(addressCounter >> 8) & 255}.${addressCounter++ & 255}`;

export const deviceId = (n: number): string => `device-${String(n).padStart(12, "0")}`;

export function call(path: string, init: RequestInit = {}): Promise<Response> {
  return exports.default.fetch(new Request(`${BASE}${path}`, init));
}

export type CreateOptions = { mode?: RoomMode; isAdult?: boolean; isPublic?: boolean; nickname?: string; device?: number; settings?: object };

export async function createRoomOverHttp(options: CreateOptions = {}): Promise<CreateRoomResponse & { status: number }> {
  const response = await call(ROUTE.ROOMS, {
    method: HTTP_METHOD.POST,
    headers: { [HEADER.ORIGIN]: ORIGIN, [HEADER.CONTENT_TYPE]: HEADER_VALUE.JSON, [HEADER.CONNECTING_IP]: freshAddress() },
    body: JSON.stringify({
      mode: options.mode ?? ROOM_MODE.REMOTE,
      isAdult: options.isAdult ?? false,
      ...(options.isPublic === undefined ? {} : { isPublic: options.isPublic }),
      nickname: options.nickname ?? "Host",
      deviceId: deviceId(options.device ?? 1),
      ageAttested: (options.isAdult ?? false) || (options.isPublic ?? false),
      ...(options.settings === undefined ? {} : { settings: options.settings }),
    }),
  });
  const body = (await response.json()) as CreateRoomResponse;
  return { ...body, status: response.status };
}

export async function roomInfo(code: string): Promise<Response> {
  return call(roomInfoPath(code), { headers: { [HEADER.ORIGIN]: ORIGIN } });
}

export class TestClient {
  readonly messages: ServerMessage[] = [];
  closeCode: number | null = null;
  private readonly waiters: Array<() => void> = [];

  private constructor(readonly socket: WebSocket) {
    socket.addEventListener("message", (event) => {
      this.messages.push(JSON.parse(String(event.data)) as ServerMessage);
      this.notify();
    });
    socket.addEventListener("close", (event) => {
      this.closeCode = event.code;
      this.notify();
    });
  }

  static async connect(code: string, address = freshAddress()): Promise<TestClient> {
    const response = await call(roomSocketPath(code), {
      headers: { [HEADER.UPGRADE]: HEADER_VALUE.WEBSOCKET, [HEADER.ORIGIN]: ORIGIN, [HEADER.CONNECTING_IP]: address },
    });
    if (response.status !== 101 || !response.webSocket) throw new Error(`upgrade failed: ${response.status}`);
    response.webSocket.accept();
    return new TestClient(response.webSocket);
  }

  /** Connects and resumes an existing player. Resolves once the first snapshot has arrived. */
  static async resume(code: string, playerId: string, token: string, device = 1): Promise<TestClient> {
    const client = await TestClient.connect(code);
    client.send({ type: CLIENT_MESSAGE.HELLO, protocol: PROTOCOL_VERSION, deviceId: deviceId(device), resume: { playerId, token } });
    await client.waitFor(SERVER_MESSAGE.SNAPSHOT);
    return client;
  }

  /** Connects and joins as a new player. Resolves with the welcome (which carries the token). */
  static async join(code: string, nickname: string, device: number, ageAttested = false) {
    const client = await TestClient.connect(code);
    client.send({
      type: CLIENT_MESSAGE.HELLO,
      protocol: PROTOCOL_VERSION,
      deviceId: deviceId(device),
      join: { nickname, ageAttested },
    });
    const welcome = await client.waitFor(SERVER_MESSAGE.WELCOME);
    await client.waitFor(SERVER_MESSAGE.SNAPSHOT);
    return { client, playerId: welcome.playerId, token: welcome.token as string };
  }

  /** Connects and asks to join an open room. Resolves with the welcome, which says the request is with the host; no snapshot follows until they answer. */
  static async ask(code: string, nickname: string, device: number, ageAttested = true) {
    const client = await TestClient.connect(code);
    client.send({
      type: CLIENT_MESSAGE.HELLO,
      protocol: PROTOCOL_VERSION,
      deviceId: deviceId(device),
      join: { nickname, ageAttested },
    });
    const welcome = await client.waitFor(SERVER_MESSAGE.WELCOME);
    return { client, playerId: welcome.playerId, token: welcome.token as string, pending: welcome.pending === true };
  }

  send(value: unknown): void {
    this.socket.send(typeof value === "string" ? value : JSON.stringify(value));
  }

  private notify(): void {
    for (const waiter of this.waiters.splice(0)) waiter();
  }

  private find<T extends ServerMessage["type"]>(type: T, from: number): Extract<ServerMessage, { type: T }> | undefined {
    return this.messages.slice(from).find((message) => message.type === type) as Extract<ServerMessage, { type: T }> | undefined;
  }

  /** Waits for a message of this type that arrived after `from` (default: any message so far or in future). */
  async waitFor<T extends ServerMessage["type"]>(type: T, from = 0, timeoutMs = 3000): Promise<Extract<ServerMessage, { type: T }>> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const found = this.find(type, from);
      if (found) return found;
      if (this.closeCode !== null) throw new Error(`socket closed (${this.closeCode}) while waiting for ${type}`);
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error(`timed out waiting for ${type}; got ${this.messages.map((m) => m.type).join(", ")}`);
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, Math.min(remaining, 50));
      });
    }
  }

  /** Waits for a snapshot (already received or future) that satisfies the test. */
  async waitForSnapshot(test: (room: RoomSnapshot) => boolean, timeoutMs = 3000): Promise<RoomSnapshot> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      for (const message of this.messages) {
        if (message.type === SERVER_MESSAGE.SNAPSHOT && test(message.room)) return message.room;
      }
      if (this.closeCode !== null) throw new Error(`socket closed (${this.closeCode}) while waiting for a snapshot`);
      if (Date.now() > deadline) throw new Error("timed out waiting for a matching snapshot");
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 25);
      });
    }
  }

  /** Sends something and waits for the next message of a type that arrives after it. */
  async request<T extends ServerMessage["type"]>(value: unknown, type: T): Promise<Extract<ServerMessage, { type: T }>> {
    const from = this.messages.length;
    this.send(value);
    return this.waitFor(type, from);
  }

  async waitForClose(timeoutMs = 3000): Promise<number> {
    const deadline = Date.now() + timeoutMs;
    while (this.closeCode === null) {
      if (Date.now() > deadline) throw new Error("timed out waiting for the socket to close");
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 25);
      });
    }
    return this.closeCode;
  }

  latestSnapshot() {
    const snapshots = this.messages.filter((message) => message.type === SERVER_MESSAGE.SNAPSHOT);
    return snapshots[snapshots.length - 1] as Extract<ServerMessage, { type: typeof SERVER_MESSAGE.SNAPSHOT }> | undefined;
  }

  close(): void {
    try {
      this.socket.close(1000);
    } catch {
      // already closed
    }
  }
}
