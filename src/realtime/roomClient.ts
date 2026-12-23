import { CLOSE_CODES, ERROR_CODE, type ErrorCode } from "../../shared/protocol/errors";
import { CLIENT_MESSAGE, SERVER_MESSAGE } from "../../shared/protocol/frames";
import { ECHO_MESSAGE, roomSocketPath, WS_CLOSE, WS_SCHEME } from "../../shared/protocol/routes";
import { PROTOCOL_VERSION } from "../../shared/protocol/version";
import { COMMAND_TYPE } from "../../shared/protocol/command-types";
import type { Command } from "../../shared/protocol/commands";
import type { ChatMessage, ReactionEmoji } from "../../shared/game/chat";
import type { Notice } from "../../shared/protocol/notices";
import type { RoomSnapshot } from "../../shared/protocol/snapshot";
import { COMMAND_OFFLINE, CONNECTION, END_REASON, SOCKET_OPEN, TIMING, type Connection, type EndReason } from "./constants";
import { Emitter } from "./emitter";

/*
 * The browser's live link to one room. It owns the WebSocket and everything that makes it dependable:
 * the hello handshake, a heartbeat that notices dead links, reconnecting with backoff, re-sending
 * unanswered commands with the same id (the server applies each id once), ignoring old snapshots, and a
 * clock-offset estimate. The socket, timers and clock are passed in, so all of it is tested without a network.
 */

/** The part of `WebSocket` this client uses; the real one satisfies it. */
export type SocketLike = {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: ((event: unknown) => void) | null;
};

export type ClientDeps = {
  createSocket(url: string): SocketLike;
  now(): number;
  setTimer(callback: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  random(): number;
};

export const ENTRY_KIND = { JOIN: "join", RESUME: "resume" } as const;
/** How this browser enters the room: take a new seat, or come back to one it already holds. */
export type Entry =
  | { kind: typeof ENTRY_KIND.JOIN; nickname: string; ageAttested: boolean }
  | { kind: typeof ENTRY_KIND.RESUME; playerId: string; token: string };

/** What the server gave a new joiner, to be kept so this browser can come back. */
export type Identity = { playerId: string; token: string; epoch: string };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** A command without its id; the client adds one. */
export type CommandInput = DistributiveOmit<Command, "cmdId">;

export type CommandResult = { ok: true } | { ok: false; code: ErrorCode | typeof COMMAND_OFFLINE; message: string; details?: Record<string, unknown> };

export type NoticeEntry = { id: number; notice: Notice };
/** A reaction someone just sent. `seq` grows with each one, so the screen can tell new ones from ones it has shown. */
export type ReactionEntry = { seq: number; id: string; from: string; emoji: ReactionEmoji };
export type ChatSendResult = { ok: true } | { ok: false; message: string };
export type ProblemReport = { code: ErrorCode; message: string; id: number };

export type ClientState = {
  connection: Connection;
  endReason: EndReason | null;
  /** The error code behind a refused join. */
  refusal: ErrorCode | null;
  playerId: string | null;
  room: RoomSnapshot | null;
  /** Open room: the request to join is with the host; there is no seat or room to show yet. */
  waiting: boolean;
  notices: readonly NoticeEntry[];
  /** The most recent chat messages, oldest first. Never stored: a reload starts from what the server still remembers. */
  chat: readonly ChatMessage[];
  /** The last message that arrived live. History replayed on connect does not count. */
  arrived: ChatMessage | null;
  /** Players who have the "ask your own" box open right now. */
  typing: readonly string[];
  /** The latest reactions (a handful), for the floating emoji. */
  reactions: readonly ReactionEntry[];
  /** The latest error that was not an answer to a command. */
  problem: ProblemReport | null;
  /** Server time minus local time, in ms, from the best clock sample. `null` until the first sample. */
  clockOffsetMs: number | null;
  /** Failed connection attempts since the last success. */
  attempt: number;
};

export type ClientOptions = {
  /** The Worker's http(s) base URL. */
  baseUrl: string;
  code: string;
  deviceId: string;
  entry: Entry;
  /** Called once when a new joiner gets their seat. */
  onIdentity?: (identity: Identity) => void;
};

type Pending = { frame: Command; createdAt: number; resolve: (result: CommandResult) => void };

export const INITIAL_CLIENT_STATE: ClientState = {
  connection: CONNECTION.IDLE,
  endReason: null,
  refusal: null,
  playerId: null,
  room: null,
  waiting: false,
  notices: [],
  chat: [],
  arrived: null,
  typing: [],
  reactions: [],
  problem: null,
  clockOffsetMs: null,
  attempt: 0,
};

function readChatMessage(value: unknown): ChatMessage | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, from, text, at } = value as Record<string, unknown>;
  return typeof id === "string" && typeof from === "string" && typeof text === "string" && typeof at === "number" ? { id, from, text, at } : null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

export function socketUrl(baseUrl: string, code: string): string {
  const url = new URL(baseUrl);
  url.protocol = url.protocol === `${WS_SCHEME.HTTP}:` ? `${WS_SCHEME.WS}:` : `${WS_SCHEME.WS}s:`;
  url.pathname = roomSocketPath(code);
  return url.toString();
}

export class RoomClient extends Emitter<ClientState> {
  private socket: SocketLike | null = null;
  private identity: { playerId: string; token: string } | null = null;
  /** Given with a request the host has not answered. It becomes the identity only once they let this person in. */
  private requested: Identity | null = null;
  private readonly pending = new Map<string, Pending>();
  private readonly chatPending = new Map<string, { resolve: (result: ChatSendResult) => void; timer: unknown }>();
  private reactionSeq = 0;
  private reconnectTimer: unknown = null;
  private heartbeatTimer: unknown = null;
  private pongTimer: unknown = null;
  private clockTimer: unknown = null;
  private welcomed = false;
  private everWelcomed = false;
  private roomClosedSeen = false;
  private leaving = false;
  private stopped = false;
  private visible = true;
  private lastRefusal: ErrorCode | null = null;
  private seq = 0;
  private samplesLeft = 0;
  private bestRtt = Number.POSITIVE_INFINITY;

  constructor(
    private readonly options: ClientOptions,
    private readonly deps: ClientDeps,
  ) {
    super(INITIAL_CLIENT_STATE);
    if (options.entry.kind === ENTRY_KIND.RESUME) this.identity = { playerId: options.entry.playerId, token: options.entry.token };
  }

  // ------------------------------------------------------------------ lifecycle

  start(): void {
    if (this.socket !== null || this.state.connection === CONNECTION.ENDED) return;
    this.stopped = false;
    this.open(CONNECTION.CONNECTING);
  }

  /** Closes the link without ending the player's seat (the page is going away or the tab lost control). */
  stop(): void {
    this.stopped = true;
    this.clearTimers();
    this.detachSocket(WS_CLOSE.NORMAL);
    this.failPending();
    if (this.state.connection !== CONNECTION.ENDED) this.set({ connection: CONNECTION.IDLE });
  }

  /** After the link ended because another tab took over, or the server was unreachable: try again. */
  reconnect(): void {
    this.clearTimers();
    this.detachSocket(WS_CLOSE.NORMAL);
    this.stopped = false;
    this.leaving = false;
    this.roomClosedSeen = false;
    this.set({ endReason: null, refusal: null, attempt: 0 });
    this.open(CONNECTION.CONNECTING);
  }

  /** Leaves the room for good: tells the server, then closes. */
  async leave(): Promise<void> {
    this.leaving = true;
    const wait = new Promise<void>((resolve) => this.deps.setTimer(resolve, TIMING.LEAVE_WAIT_MS));
    await Promise.race([this.send({ type: COMMAND_TYPE.ROOM_LEAVE }), wait]);
    this.end(END_REASON.LEFT);
  }

  notifyVisible(visible: boolean): void {
    this.visible = visible;
    if (!visible || this.stopped) return;
    if (this.state.connection === CONNECTION.ONLINE) this.probe();
    else if (this.state.connection === CONNECTION.RECONNECTING) this.reconnectNow();
  }

  notifyOnline(): void {
    if (!this.stopped && this.state.connection === CONNECTION.RECONNECTING) this.reconnectNow();
  }

  dismissNotices(throughId: number): void {
    this.set({ notices: this.state.notices.filter((entry) => entry.id > throughId) });
  }

  dismissProblem(): void {
    this.set({ problem: null });
  }

  // ------------------------------------------------------------------ chat and reactions (never queued or re-sent)

  /** Sends a chat message and says whether the room accepted it. A message is never kept for later: offline means failed. */
  sendChat(text: string): Promise<ChatSendResult> {
    const socket = this.socket;
    if (!this.welcomed || socket === null || socket.readyState !== SOCKET_OPEN) {
      return Promise.resolve({ ok: false, message: "You are offline. Try again when you are back." });
    }
    const ref = `c${++this.seq}`;
    return new Promise<ChatSendResult>((resolve) => {
      const timer = this.deps.setTimer(() => {
        this.chatPending.delete(ref);
        resolve({ ok: false, message: "The message did not go through." });
      }, TIMING.CHAT_WAIT_MS);
      this.chatPending.set(ref, { resolve, timer });
      socket.send(JSON.stringify({ type: CLIENT_MESSAGE.CHAT, ref, text }));
    });
  }

  sendReaction(emoji: ReactionEmoji): void {
    const socket = this.socket;
    if (!this.welcomed || socket === null || socket.readyState !== SOCKET_OPEN) return;
    socket.send(JSON.stringify({ type: CLIENT_MESSAGE.REACTION, emoji }));
  }

  sendTyping(on: boolean): void {
    const socket = this.socket;
    if (!this.welcomed || socket === null || socket.readyState !== SOCKET_OPEN) return;
    socket.send(JSON.stringify({ type: CLIENT_MESSAGE.TYPING, on }));
  }

  private onTyping(message: Record<string, unknown>): void {
    const from = message.from;
    if (typeof from !== "string") return;
    const others = this.state.typing.filter((id) => id !== from);
    this.set({ typing: message.on === true ? [...others, from] : others });
  }

  private settleChat(ref: string, result: ChatSendResult): void {
    const entry = this.chatPending.get(ref);
    if (entry === undefined) return;
    this.deps.clearTimer(entry.timer);
    this.chatPending.delete(ref);
    entry.resolve(result);
  }

  private onChat(message: Record<string, unknown>): void {
    const chat = readChatMessage(message.message);
    if (chat === null) return;
    if (!this.state.chat.some((existing) => existing.id === chat.id)) {
      this.set({ chat: [...this.state.chat, chat].slice(-TIMING.MAX_CHAT_MESSAGES), arrived: chat });
    }
    if (typeof message.ref === "string") this.settleChat(message.ref, { ok: true });
  }

  /** The server's recent messages replace what is shown: they are the whole truth, including ones missed while offline. */
  private onChatHistory(message: Record<string, unknown>): void {
    if (!Array.isArray(message.messages)) return;
    const messages = message.messages.map(readChatMessage).filter((entry): entry is ChatMessage => entry !== null);
    this.set({ chat: messages.slice(-TIMING.MAX_CHAT_MESSAGES) });
  }

  private onReaction(message: Record<string, unknown>): void {
    if (typeof message.id !== "string" || typeof message.from !== "string" || typeof message.emoji !== "string") return;
    const entry: ReactionEntry = { seq: ++this.reactionSeq, id: message.id, from: message.from, emoji: message.emoji as ReactionEmoji };
    this.set({ reactions: [...this.state.reactions, entry].slice(-TIMING.MAX_QUEUED_REACTIONS) });
  }

  // ------------------------------------------------------------------ commands

  send(command: CommandInput): Promise<CommandResult> {
    if (this.state.connection === CONNECTION.ENDED || this.stopped) {
      return Promise.resolve({ ok: false, code: COMMAND_OFFLINE, message: "Not connected to the room." });
    }
    const frame = { ...command, cmdId: this.newCmdId() } as Command;
    return new Promise<CommandResult>((resolve) => {
      this.pending.set(frame.cmdId, { frame, createdAt: this.deps.now(), resolve });
      this.flush(frame.cmdId);
    });
  }

  private newCmdId(): string {
    this.seq += 1;
    const salt = Math.floor(this.deps.random() * 36 ** 6).toString(36).padStart(6, "0");
    return `c${this.deps.now().toString(36)}${salt}${this.seq.toString(36)}`;
  }

  private flush(cmdId: string): void {
    const entry = this.pending.get(cmdId);
    if (entry === undefined || !this.welcomed || this.socket === null || this.socket.readyState !== SOCKET_OPEN) return;
    this.socket.send(JSON.stringify(entry.frame));
  }

  /** After (re)connecting: replay what was waiting, dropping anything too old to still make sense. */
  private resendPending(): void {
    const now = this.deps.now();
    for (const [cmdId, entry] of [...this.pending]) {
      if (now - entry.createdAt > TIMING.COMMAND_TTL_MS) {
        this.pending.delete(cmdId);
        entry.resolve({ ok: false, code: COMMAND_OFFLINE, message: "The connection dropped before that went through." });
      } else {
        this.flush(cmdId);
      }
    }
  }

  private failPending(): void {
    for (const entry of this.pending.values()) {
      entry.resolve({ ok: false, code: COMMAND_OFFLINE, message: "Not connected to the room." });
    }
    this.pending.clear();
  }

  // ------------------------------------------------------------------ socket

  private open(connection: Connection): void {
    if (this.stopped) return;
    this.reconnectTimer = null;
    this.welcomed = false;
    this.lastRefusal = null;
    const socket = this.deps.createSocket(socketUrl(this.options.baseUrl, this.options.code));
    this.socket = socket;
    this.set({ connection });
    socket.onopen = () => {
      if (this.socket === socket) this.sendHello(socket);
    };
    socket.onmessage = (event) => {
      if (this.socket === socket) this.onMessage(event.data);
    };
    socket.onclose = (event) => {
      if (this.socket === socket) this.onClose(event.code);
    };
    socket.onerror = () => {
      // A close event always follows; that is where it is handled.
    };
  }

  private sendHello(socket: SocketLike): void {
    const base = { type: CLIENT_MESSAGE.HELLO, protocol: PROTOCOL_VERSION, deviceId: this.options.deviceId };
    const { entry } = this.options;
    const hello =
      this.identity !== null
        ? { ...base, resume: { playerId: this.identity.playerId, token: this.identity.token } }
        : entry.kind === ENTRY_KIND.JOIN
          ? { ...base, join: { nickname: entry.nickname, ageAttested: entry.ageAttested } }
          : base;
    socket.send(JSON.stringify(hello));
  }

  private detachSocket(code: number): void {
    const socket = this.socket;
    this.socket = null;
    if (socket === null) return;
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
    try {
      socket.close(code);
    } catch {
      // Already closed.
    }
  }

  private onMessage(data: unknown): void {
    if (typeof data !== "string") return;
    if (data === ECHO_MESSAGE.PONG) {
      this.onPong();
      return;
    }
    let message: unknown;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }
    if (!isRecord(message) || typeof message.type !== "string") return;

    switch (message.type) {
      case SERVER_MESSAGE.WELCOME:
        this.onWelcome(message);
        return;
      case SERVER_MESSAGE.SNAPSHOT:
        this.onSnapshot(message);
        return;
      case SERVER_MESSAGE.ACK: {
        const entry = typeof message.cmdId === "string" ? this.pending.get(message.cmdId) : undefined;
        if (entry !== undefined && typeof message.cmdId === "string") {
          this.pending.delete(message.cmdId);
          entry.resolve({ ok: true });
        }
        return;
      }
      case SERVER_MESSAGE.ERROR:
        this.onError(message);
        return;
      case SERVER_MESSAGE.TIME_PONG:
        this.onClockPong(message);
        return;
      case SERVER_MESSAGE.ROOM_CLOSED:
        this.roomClosedSeen = true;
        return;
      case SERVER_MESSAGE.CHAT:
        this.onChat(message);
        return;
      case SERVER_MESSAGE.CHAT_HISTORY:
        this.onChatHistory(message);
        return;
      case SERVER_MESSAGE.TYPING:
        this.onTyping(message);
        return;
      case SERVER_MESSAGE.REACTION:
        this.onReaction(message);
        return;
    }
  }

  private onWelcome(message: Record<string, unknown>): void {
    if (typeof message.playerId !== "string") return;
    const token = typeof message.token === "string" ? message.token : null;
    const waiting = message.pending === true;
    this.requested = null;
    if (token !== null && waiting) {
      // Not kept: if the link drops, the request is gone on the server, so this browser asks again.
      if (typeof message.epoch === "string") this.requested = { playerId: message.playerId, token, epoch: message.epoch };
    } else if (token !== null) {
      this.identity = { playerId: message.playerId, token };
      if (typeof message.epoch === "string") this.options.onIdentity?.({ playerId: message.playerId, token, epoch: message.epoch });
    }
    this.welcomed = true;
    this.everWelcomed = true;
    this.set({
      connection: CONNECTION.ONLINE,
      playerId: message.playerId,
      waiting,
      attempt: 0,
      refusal: null,
      clockOffsetMs: this.state.clockOffsetMs ?? (typeof message.serverNow === "number" ? message.serverNow - this.deps.now() : null),
    });
    this.resendPending();
    this.scheduleHeartbeat();
    this.samplesLeft = TIMING.CLOCK_SAMPLES;
    this.bestRtt = Number.POSITIVE_INFINITY;
    this.requestClockSample();
  }

  private onSnapshot(message: Record<string, unknown>): void {
    const room = message.room;
    if (!isRecord(room) || typeof room.version !== "number" || typeof room.epoch !== "string") return;
    const current = this.state.room;
    // A snapshot is the whole truth, so it only has to be newer than what is shown; older ones are dropped.
    if (current !== null && current.epoch === room.epoch && room.version <= current.version) return;
    const incoming = Array.isArray(message.notices) ? (message.notices as Notice[]) : [];
    const added = incoming.map((notice) => ({ id: ++this.seq, notice }));
    const notices = [...this.state.notices, ...added].slice(-TIMING.MAX_QUEUED_NOTICES);
    if (this.requested !== null) {
      // A first snapshot after waiting means the host said yes.
      this.identity = { playerId: this.requested.playerId, token: this.requested.token };
      this.options.onIdentity?.(this.requested);
      this.requested = null;
    }
    const next = room as unknown as RoomSnapshot;
    // A new card (or turn) ends every open question box, so the notices go with it.
    const sameCard = this.state.room?.turn?.id === next.turn?.id && this.state.room?.turn?.prompt?.id === next.turn?.prompt?.id;
    // Someone who reloads loses their box without saying so, so dropping offline also drops their notice.
    const typing = sameCard ? this.state.typing.filter((id) => next.players.some((player) => player.id === id && player.online)) : [];
    this.set({ room: next, notices, waiting: false, typing });
  }

  private onError(message: Record<string, unknown>): void {
    const code = typeof message.code === "string" ? (message.code as ErrorCode) : ERROR_CODE.INTERNAL;
    const text = typeof message.message === "string" ? message.message : "Something went wrong.";
    if (typeof message.cmdId === "string" && this.chatPending.has(message.cmdId)) {
      this.settleChat(message.cmdId, { ok: false, message: text });
      return;
    }
    const entry = typeof message.cmdId === "string" ? this.pending.get(message.cmdId) : undefined;
    if (entry !== undefined && typeof message.cmdId === "string") {
      this.pending.delete(message.cmdId);
      entry.resolve({ ok: false, code, message: text, ...(isRecord(message.details) ? { details: message.details } : {}) });
      return;
    }
    this.lastRefusal = code;
    this.set({ problem: { code, message: text, id: ++this.seq } });
  }

  private onClose(code: number): void {
    this.socket = null;
    this.stopTimers();
    if (this.leaving) return this.end(END_REASON.LEFT);
    switch (code) {
      case CLOSE_CODES.LEAVE:
        return this.end(END_REASON.LEFT);
      case CLOSE_CODES.KICKED:
        return this.end(END_REASON.KICKED);
      case CLOSE_CODES.DECLINED:
        return this.end(END_REASON.DECLINED);
      case CLOSE_CODES.ROOM_CLOSED:
        return this.end(END_REASON.ROOM_CLOSED);
      case CLOSE_CODES.GAME_ENDED:
        return this.end(END_REASON.GAME_ENDED);
      case CLOSE_CODES.AUTH:
        return this.end(END_REASON.SEAT_GONE);
      case CLOSE_CODES.REPLACED:
        return this.end(END_REASON.REPLACED);
      case CLOSE_CODES.OUTDATED:
        return this.end(END_REASON.OUTDATED);
      case CLOSE_CODES.JOIN_REFUSED:
        return this.end(END_REASON.REFUSED, this.lastRefusal);
      default:
        if (this.roomClosedSeen) return this.end(END_REASON.ROOM_CLOSED);
        if (!this.stopped) this.scheduleReconnect();
    }
  }

  private end(reason: EndReason, refusal: ErrorCode | null = null): void {
    this.clearTimers();
    this.detachSocket(WS_CLOSE.NORMAL);
    this.failPending();
    this.set({ connection: CONNECTION.ENDED, endReason: reason, refusal });
  }

  // ------------------------------------------------------------------ reconnecting

  private scheduleReconnect(): void {
    const attempt = this.state.attempt + 1;
    if (!this.everWelcomed && attempt >= TIMING.MAX_FAILED_ATTEMPTS) {
      this.end(END_REASON.UNREACHABLE);
      return;
    }
    this.set({ connection: CONNECTION.RECONNECTING, attempt });
    const steps = TIMING.BACKOFF_MS;
    const base = steps[attempt - 1] ?? TIMING.BACKOFF_CAP_MS;
    const wait = Math.min(base, TIMING.BACKOFF_CAP_MS) * (1 - TIMING.JITTER + this.deps.random() * 2 * TIMING.JITTER);
    this.reconnectTimer = this.deps.setTimer(() => this.open(CONNECTION.RECONNECTING), wait);
  }

  private reconnectNow(): void {
    if (this.reconnectTimer === null) return;
    this.deps.clearTimer(this.reconnectTimer);
    this.open(CONNECTION.RECONNECTING);
  }

  // ------------------------------------------------------------------ heartbeat and clock

  private scheduleHeartbeat(): void {
    if (this.heartbeatTimer !== null) this.deps.clearTimer(this.heartbeatTimer);
    this.heartbeatTimer = this.deps.setTimer(() => {
      this.heartbeatTimer = null;
      if (this.visible) this.probe();
      this.scheduleHeartbeat();
    }, TIMING.HEARTBEAT_MS);
  }

  /** Sends a ping and expects the pong soon; if it never comes the link is treated as dead. */
  private probe(): void {
    const socket = this.socket;
    if (socket === null || socket.readyState !== SOCKET_OPEN || this.pongTimer !== null) return;
    socket.send(ECHO_MESSAGE.PING);
    this.pongTimer = this.deps.setTimer(() => {
      this.pongTimer = null;
      if (this.socket !== socket) return;
      this.detachSocket(WS_CLOSE.NORMAL);
      this.stopTimers();
      this.scheduleReconnect();
    }, TIMING.PONG_TIMEOUT_MS);
  }

  private onPong(): void {
    if (this.pongTimer !== null) {
      this.deps.clearTimer(this.pongTimer);
      this.pongTimer = null;
    }
  }

  private requestClockSample(): void {
    const socket = this.socket;
    if (socket === null || socket.readyState !== SOCKET_OPEN || this.samplesLeft <= 0) return;
    this.samplesLeft -= 1;
    socket.send(JSON.stringify({ type: CLIENT_MESSAGE.TIME_PING, t: this.deps.now() }));
  }

  private onClockPong(message: Record<string, unknown>): void {
    if (typeof message.t !== "number" || typeof message.serverNow !== "number") return;
    const now = this.deps.now();
    const rtt = now - message.t;
    if (rtt >= 0 && rtt < this.bestRtt) {
      this.bestRtt = rtt;
      this.set({ clockOffsetMs: message.serverNow + rtt / 2 - now });
    }
    if (this.samplesLeft > 0) this.clockTimer = this.deps.setTimer(() => this.requestClockSample(), TIMING.CLOCK_SAMPLE_GAP_MS);
  }

  private stopTimers(): void {
    for (const key of ["heartbeatTimer", "pongTimer", "clockTimer"] as const) {
      if (this[key] !== null) this.deps.clearTimer(this[key]);
      this[key] = null;
    }
  }

  private clearTimers(): void {
    this.stopTimers();
    if (this.reconnectTimer !== null) this.deps.clearTimer(this.reconnectTimer);
    this.reconnectTimer = null;
  }
}

/** Dependencies for the real browser. */
export function browserDeps(): ClientDeps {
  return {
    createSocket: (url) => new WebSocket(url) as unknown as SocketLike,
    now: () => Date.now(),
    setTimer: (callback, ms) => setTimeout(callback, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    random: () => Math.random(),
  };
}
