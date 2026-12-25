import { DurableObject } from "cloudflare:workers";
import { HARD_MAX_PLAYERS, MAX_JOIN_REQUESTS, PHOTO_UPLOADS_PER_MINUTE } from "@shared/game/constants";
import { PLAYER_KIND, ROOM_MODE, ROOM_STATUS, type RoomMode, TURN_PHASE } from "@shared/game/enums";
import { checkPhotoBytes, type PhotoMime } from "@shared/game/photo";
import { cryptoRng } from "@shared/game/rng";
import type { SettingsPatch } from "@shared/game/settings";
import type { ReactionEmoji } from "@shared/game/chat";
import { COMMAND_TYPE } from "@shared/protocol/command-types";
import { CLOSE_CODES, ERROR_CODE, ERROR_DETAIL, type CloseCode, type ErrorCode, type ProtocolError } from "@shared/protocol/errors";
import {
  CLIENT_MESSAGE,
  parseClientFrame,
  SERVER_MESSAGE,
  type Hello,
  type ServerMessage,
} from "@shared/protocol/messages";
import type { Notice } from "@shared/protocol/notices";
import { ECHO_MESSAGE, WS_CLOSE } from "@shared/protocol/routes";
import type { RoomInfoResponse } from "@shared/protocol/rooms";
import { PROTOCOL_VERSION } from "@shared/protocol/version";
import { EFFECT_TYPE, INPUT_TYPE } from "../engine/enums";
import { createRoom, nextDeadline, reduce, type Effect, type EngineInput, type EngineResult, type RoomState } from "../engine";
import { needsApproval } from "../engine/membership";
import { listingFor, updateListing } from "../directory/sync";
import { buildSnapshot } from "../engine/snapshot";
import { canActFor, getPlayer } from "../engine/state";
import { errorBody, HEADER, HEADER_VALUE, HTTP_STATUS, jsonResponse } from "../http";
import { PROMPT_CATALOG } from "../prompts/catalog";
import { ENV_FLAG } from "../http";
import { AI_TIMEOUT_MS, BotAi, buildMessages, type AiRun } from "../bot/ai";
import { banter, planMove, replyTo, type BotMove, type BotSay } from "../bot/brain";
import type { Command } from "@shared/protocol/commands";
import type { ChatMessage } from "@shared/game/chat";
import {
  BOT_RECHECK_MS,
  BOT_WAITS_FOR_TYPING_MS,
  CLOSING_SOCKETS_FACTOR,
  EXTRA_SOCKETS,
  HELLO_TIMEOUT_MS,
  CLOSE_ROOM_WHEN_GAME_ENDS,
  JOINS_PER_MINUTE,
  MAX_RATE_STRIKES,
  MESSAGE_BURST,
  MESSAGES_PER_SECOND,
} from "./limits";
import { NOTICE_CODE } from "@shared/protocol/notices";
import { emojiIn, STAT_METRIC, type StatEvent } from "@shared/protocol/stats";
import { countOf, trackStats } from "../stats/track";
import { ChatHub } from "./chat";
import { RoomStore, type TokenMap, type TokenRecord } from "./persistence";
import { SlidingWindow, TokenBucket } from "./rateLimit";
import {
  constantTimeEqual,
  generateEpoch,
  generatePlayerId,
  generateToken,
  hashDevice,
  hashToken,
} from "./tokens";

/** What is remembered about each socket across hibernation (max 16 KB). */
type Attachment = { playerId: string | null; connectedAt: number };

/** Close codes that are reserved and may not be sent in a Close frame. */
const RESERVED_CLOSE_CODES: readonly number[] = [WS_CLOSE.NO_STATUS, WS_CLOSE.ABNORMAL, WS_CLOSE.TLS_FAILURE];
const CLOSE_REASON = "closing";
const SOCKET_OPEN = 1;

export type InitInput = {
  code: string;
  mode: RoomMode;
  isAdult: boolean;
  /** An open room: listed for strangers (the Worker has already checked that open rooms are switched on). */
  isPublic?: boolean;
  bot?: boolean;
  nickname: string;
  deviceId: string;
  ageAttested: boolean;
  settings?: SettingsPatch;
};

export type InitResult =
  | { ok: true; playerId: string; token: string; epoch: string }
  | { ok: false; taken: true }
  | { ok: false; taken: false; error: ProtocolError };

type ApplyResult = Extract<EngineResult, { ok: true }> | { ok: false; error: ProtocolError };

type Limiter = { bucket: TokenBucket; strikes: number };

export type PhotoUpload = { actorId: string; token: string; playerId: string; bytes: ArrayBuffer };
export type PhotoUploadResult = { ok: true; rev: number } | { ok: false; error: ProtocolError };
export type PhotoDownload = { rev: number; mime: PhotoMime; bytes: ArrayBuffer };

/** Storage key for the AI calls this room has made; it goes when the room is destroyed. */
const AI_CALLS_KEY = "bot.aiCalls";

/**
 * One game room. A single-threaded actor: the pure engine decides, this class does the I/O.
 *
 * Rule for every handler: do the asynchronous work first (hashing), then run the synchronous
 * "read state, reduce, write to SQLite, swap, broadcast" section with no `await` inside it. Other
 * messages can run during an `await`, but never during that section, so a room can never be
 * changed by two messages at once.
 */
export class RoomDO extends DurableObject<Env> {
  private readonly store: RoomStore;
  private state: RoomState | null = null;
  private tokens: TokenMap = new Map();
  /** The time the single alarm is set for (null = none). */
  private armedAt: number | null = null;
  private readonly limiters = new WeakMap<WebSocket, Limiter>();
  private readonly joinWindow = new SlidingWindow(JOINS_PER_MINUTE, 60_000);
  private readonly photoWindow = new SlidingWindow(PHOTO_UPLOADS_PER_MINUTE, 60_000);
  /** Chat lives in memory only (never in SQLite), so it costs no database writes. */
  // Replaced whenever a room is created or destroyed, so one room's chat can never reach the next room that reuses this object.
  private chat = new ChatHub();
  /** What the list of open rooms was last told about this room ('' = removed), so it is only told when something changes. */
  private listedAs: string | null = null;
  /** The bot's next move and anything it is about to say. Plain timers: they are short, and keep the room awake only while waiting. */
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private botKey: string | null = null;
  private readonly botTalk = new Set<ReturnType<typeof setTimeout>>();
  /** While a person is typing a question, a bot waits before answering the card. */
  private typingUntil = 0;
  private botAi: BotAi = this.newBotAi();
  /** Everyone who has been in the room, as long as their words can still be in the chat history. */
  private readonly seenNames = new Set<string>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new RoomStore(ctx.storage);
    // Answered by the runtime without waking the object (no duration charge).
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(ECHO_MESSAGE.PING, ECHO_MESSAGE.PONG));
    void ctx.blockConcurrencyWhile(async () => {
      if (!this.store.hasSchema()) return;
      this.store.migrate();
      const loaded = this.store.load();
      if (loaded === null) return;
      this.state = loaded.state;
      this.tokens = loaded.tokens;
      this.armedAt = await ctx.storage.getAlarm();
      await this.reconcilePresence();
    });
  }

  // ---------------------------------------------------------------- RPC (called by the Worker)

  /** Creates the room in this (so far empty) object. Reports `taken` if the code is already in use. */
  async init(input: InitInput): Promise<InitResult> {
    if (this.state !== null) return { ok: false, taken: true };
    this.chat = new ChatHub();
    const epoch = generateEpoch();
    const [deviceHash, token] = [await hashDevice(epoch, input.deviceId), generateToken()];
    const tokenHash = await hashToken(epoch, token);
    // Synchronous from here: nothing else can touch the room.
    if (this.state !== null) return { ok: false, taken: true };

    const created = createRoom(
      {
        code: input.code,
        epoch,
        mode: input.mode,
        isAdult: input.isAdult,
        ...(input.isPublic === undefined ? {} : { isPublic: input.isPublic }),
        hostNickname: input.nickname,
        hostDeviceHash: deviceHash,
        ageAttested: input.ageAttested,
        ...(input.settings === undefined ? {} : { settings: input.settings }),
        ...(input.bot === undefined ? {} : { bot: input.bot }),
      },
      this.engineContext(),
    );
    if (!created.ok) return { ok: false, taken: false, error: created.error };

    const tokens: TokenMap = new Map([[created.hostId, { hash: tokenHash, exp: created.state.hardExpiresAt }]]);
    try {
      this.store.migrate();
      this.store.save(created.state, tokens);
    } catch (error) {
      console.error("init: could not save the new room", error);
      return { ok: false, taken: false, error: { code: ERROR_CODE.SERVICE_DEGRADED, message: "Could not save the room." } };
    }
    this.state = created.state;
    this.tokens = tokens;
    this.track([countOf(STAT_METRIC.ROOMS, 1, created.state.mode), countOf(STAT_METRIC.JOINS)]);
    this.syncListing();
    await this.arm();
    return { ok: true, playerId: created.hostId, token, epoch };
  }

  /** What a visitor may know before joining, or null if there is no such room. */
  info(): RoomInfoResponse | null {
    const state = this.state;
    if (state === null || state.status === ROOM_STATUS.EXPIRED) return null;
    const maxPlayers = Math.min(state.settings.maxPlayers, HARD_MAX_PLAYERS);
    const lobby = state.status === ROOM_STATUS.LOBBY;
    return {
      code: state.code,
      mode: state.mode,
      isAdult: state.isAdult,
      isPublic: state.isPublic,
      adultsOnly: state.isAdult || state.isPublic,
      needsApproval: needsApproval(state),
      status: state.status,
      playerCount: state.players.length,
      maxPlayers,
      joinable: state.players.length < maxPlayers && (lobby || state.settings.lateJoin),
    };
  }

  /**
   * Stores a player's photo thumbnail. The caller proves who they are with their guest token; they may
   * set their own photo or the photo of a shared-screen seat they control, and only while the host allows
   * photos. The bytes are checked again here (size and image type), written, and then the engine records
   * the new version so every client learns about it in the next snapshot.
   */
  async uploadPhoto(input: PhotoUpload): Promise<PhotoUploadResult> {
    const epoch = this.state?.epoch;
    if (this.state === null || epoch === undefined) return fail(ERROR_CODE.ROOM_NOT_FOUND, "No such room.");
    const tokenHash = await hashToken(epoch, input.token);
    // Synchronous from here: nothing else can touch the room until the photo and the new version are saved.
    const state = this.state;
    if (state === null) return fail(ERROR_CODE.ROOM_NOT_FOUND, "No such room.");
    const record = this.tokens.get(input.actorId);
    const actor = getPlayer(state, input.actorId);
    if (actor === undefined || record === undefined || record.exp < Date.now() || !constantTimeEqual(record.hash, tokenHash)) {
      return fail(ERROR_CODE.NOT_ALLOWED, "Sign in to the room first.");
    }
    const target = getPlayer(state, input.playerId);
    if (target === undefined) return fail(ERROR_CODE.PLAYER_NOT_FOUND, "No such player in this room.");
    if (!canActFor(actor, target)) return fail(ERROR_CODE.NOT_ALLOWED, "You can only change your own picture.");
    if (!state.settings.allowPhotos) return fail(ERROR_CODE.NOT_ALLOWED, "The host has not turned on player photos.");
    if (!this.photoWindow.allow(Date.now())) return fail(ERROR_CODE.RATE_LIMITED, "Too many photos at once. Try again in a moment.");
    const bytes = new Uint8Array(input.bytes);
    const checked = checkPhotoBytes(bytes);
    if (!checked.ok) return fail(ERROR_CODE.INVALID_PAYLOAD, checked.reason);

    const rev = Math.max(Date.now(), target.photoRev + 1);
    try {
      this.store.putPhoto(target.id, { rev, mime: checked.mime, data: bytes });
    } catch (error) {
      console.error("uploadPhoto: could not save the photo", error);
      return fail(ERROR_CODE.SERVICE_DEGRADED, "The server could not save that. Please try again.");
    }
    const result = await this.apply({ type: INPUT_TYPE.PHOTO, playerId: target.id, rev });
    if (!result.ok) {
      this.store.dropPhoto(target.id, rev);
      return { ok: false, error: result.error };
    }
    return { ok: true, rev };
  }

  /** A player's photo, or null when there is none (or photos are off). Anyone holding the room code and the id may read it. */
  photo(playerId: string): PhotoDownload | null {
    const state = this.state;
    if (state === null || !state.settings.allowPhotos) return null;
    const player = getPlayer(state, playerId);
    if (player === undefined || player.photoRev === 0) return null;
    const stored = this.store.getPhoto(playerId);
    if (stored === null || stored.rev !== player.photoRev) return null;
    return { rev: stored.rev, mime: stored.mime, bytes: stored.data.slice().buffer };
  }

  // ---------------------------------------------------------------- HTTP / WebSocket entry

  override async fetch(request: Request): Promise<Response> {
    const state = this.state;
    if (state === null) {
      return jsonResponse(errorBody(ERROR_CODE.ROOM_NOT_FOUND, "No such room."), HTTP_STATUS.NOT_FOUND);
    }
    if (request.headers.get(HEADER.UPGRADE)?.toLowerCase() !== HEADER_VALUE.WEBSOCKET) {
      return jsonResponse(errorBody(ERROR_CODE.INVALID_PAYLOAD, "Expected a WebSocket upgrade."), HTTP_STATUS.UPGRADE_REQUIRED);
    }
    // People waiting outside an open room get their own allowance, so they can never crowd out players who are reconnecting.
    const socketLimit = Math.min(state.settings.maxPlayers, HARD_MAX_PLAYERS) + EXTRA_SOCKETS + (state.isPublic ? MAX_JOIN_REQUESTS : 0);
    if (!this.makeRoomForSocket(socketLimit)) {
      return jsonResponse(errorBody(ERROR_CODE.ROOM_FULL, "Too many connections to this room."), HTTP_STATUS.SERVICE_UNAVAILABLE);
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    const attachment: Attachment = { playerId: null, connectedAt: Date.now() };
    server.serializeAttachment(attachment);
    await this.arm();
    return new Response(null, { status: HTTP_STATUS.SWITCHING_PROTOCOLS, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (this.state === null) {
      ws.close(CLOSE_CODES.ROOM_CLOSED, CLOSE_REASON);
      return;
    }
    if (typeof message !== "string") {
      this.sendError(ws, ERROR_CODE.INVALID_PAYLOAD, "Only text messages are supported.");
      return;
    }
    if (!this.withinRateLimit(ws)) return;

    const parsed = parseClientFrame(message);
    if (!parsed.ok) {
      this.sendError(ws, parsed.error.code, parsed.error.message);
      return;
    }
    const frame = parsed.frame;
    const attachment = this.attachmentOf(ws);

    switch (frame.type) {
      case CLIENT_MESSAGE.HELLO:
        await this.handleHello(ws, attachment, frame);
        return;
      case CLIENT_MESSAGE.TIME_PING:
        this.send(ws, { type: SERVER_MESSAGE.TIME_PONG, t: frame.t, serverNow: Date.now() });
        return;
      case CLIENT_MESSAGE.CHAT:
        this.handleChat(ws, attachment, frame.ref, frame.text);
        return;
      case CLIENT_MESSAGE.REACTION:
        this.handleReaction(ws, attachment, frame.emoji);
        return;
      case CLIENT_MESSAGE.TYPING:
        await this.handleTyping(attachment, frame.on);
        return;
      default: {
        if (attachment.playerId === null) {
          this.sendError(ws, ERROR_CODE.NOT_ALLOWED, "Say hello first.", undefined, frame.cmdId);
          return;
        }
        const result = await this.apply({ type: INPUT_TYPE.COMMAND, actorId: attachment.playerId, command: frame });
        if (!result.ok) {
          this.sendError(ws, result.error.code, result.error.message, result.error.details, frame.cmdId);
        } else {
          this.send(ws, { type: SERVER_MESSAGE.ACK, cmdId: frame.cmdId, v: result.state.version });
        }
      }
    }
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    await this.onSocketGone(ws);
    try {
      ws.close(RESERVED_CLOSE_CODES.includes(code) ? WS_CLOSE.NORMAL : code, CLOSE_REASON);
    } catch {
      // already closed
    }
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.onSocketGone(ws);
  }

  /** The single alarm: every deadline the engine knows about, plus sockets that never said hello. */
  override async alarm(): Promise<void> {
    this.armedAt = null;
    if (this.state === null) return;
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = this.attachmentOf(ws);
      if (ws.readyState === SOCKET_OPEN && attachment.playerId === null && now - attachment.connectedAt >= HELLO_TIMEOUT_MS) {
        this.closeQuietly(ws, CLOSE_CODES.HELLO_TIMEOUT);
      }
    }
    await this.apply({ type: INPUT_TYPE.TICK });
  }

  // ---------------------------------------------------------------- handshake

  private async handleHello(ws: WebSocket, attachment: Attachment, hello: Hello): Promise<void> {
    if (attachment.playerId !== null) {
      this.sendError(ws, ERROR_CODE.NOT_ALLOWED, "Already connected.");
      return;
    }
    if (hello.protocol !== PROTOCOL_VERSION) {
      this.sendError(ws, ERROR_CODE.PROTOCOL_OUTDATED, "Please reload the page to get the latest version.");
      this.closeQuietly(ws, CLOSE_CODES.OUTDATED);
      return;
    }
    const epoch = this.state?.epoch;
    if (epoch === undefined) return;

    if (hello.resume !== undefined) {
      const tokenHash = await hashToken(epoch, hello.resume.token);
      await this.resume(ws, hello.resume.playerId, tokenHash);
      return;
    }
    if (hello.join !== undefined) {
      if (!this.joinWindow.allow(Date.now())) {
        this.sendError(ws, ERROR_CODE.RATE_LIMITED, "Too many people are joining at once. Try again in a moment.");
        this.closeQuietly(ws, CLOSE_CODES.JOIN_REFUSED);
        return;
      }
      const deviceHash = await hashDevice(epoch, hello.deviceId);
      const token = generateToken();
      const record: TokenRecord = { hash: await hashToken(epoch, token), exp: this.state?.hardExpiresAt ?? 0 };
      await this.join(ws, hello.join.nickname, hello.join.ageAttested, deviceHash, token, record);
    }
  }

  private async resume(ws: WebSocket, playerId: string, tokenHash: string): Promise<void> {
    const state = this.state;
    const record = this.tokens.get(playerId);
    const known = state?.players.some((player) => player.id === playerId && player.kind === PLAYER_KIND.DEVICE);
    if (state === null || !known || record === undefined || record.exp < Date.now() || !constantTimeEqual(record.hash, tokenHash)) {
      this.sendError(ws, ERROR_CODE.PLAYER_NOT_FOUND, "That seat is no longer available.");
      this.closeQuietly(ws, CLOSE_CODES.AUTH);
      return;
    }
    // One socket per player: a newer connection replaces the older one.
    for (const other of this.ctx.getWebSockets()) {
      if (other !== ws && this.attachmentOf(other).playerId === playerId) this.closeQuietly(other, CLOSE_CODES.REPLACED);
    }
    ws.serializeAttachment({ ...this.attachmentOf(ws), playerId } satisfies Attachment);
    await this.apply({ type: INPUT_TYPE.PRESENCE, playerId, online: true });
    this.welcome(ws, playerId);
  }

  private async join(
    ws: WebSocket,
    nickname: string,
    ageAttested: boolean,
    deviceHash: string,
    token: string,
    record: TokenRecord,
  ): Promise<void> {
    const result = await this.apply({ type: INPUT_TYPE.JOIN, nickname, deviceHash, ageAttested }, record);
    if (!result.ok) {
      this.sendError(ws, result.error.code, result.error.message, result.error.details);
      this.closeQuietly(ws, CLOSE_CODES.JOIN_REFUSED);
      return;
    }
    const queued = result.effects.find((effect) => effect.type === EFFECT_TYPE.QUEUED);
    if (queued?.type === EFFECT_TYPE.QUEUED) {
      // An open room: the request is with the host. The socket is remembered under the request id, which becomes the player id
      // if the host lets them in. They get no snapshot (and so see nothing of the room) until then.
      ws.serializeAttachment({ ...this.attachmentOf(ws), playerId: queued.requestId } satisfies Attachment);
      this.send(ws, { type: SERVER_MESSAGE.WELCOME, protocol: PROTOCOL_VERSION, playerId: queued.requestId, token, epoch: this.state?.epoch ?? "", serverNow: Date.now(), pending: true });
      return;
    }
    const joined = result.effects.find((effect) => effect.type === EFFECT_TYPE.JOINED);
    if (joined?.type !== EFFECT_TYPE.JOINED) return;
    ws.serializeAttachment({ ...this.attachmentOf(ws), playerId: joined.playerId } satisfies Attachment);
    this.welcome(ws, joined.playerId, token);
  }

  /** Whether this socket belongs to someone in the room (not to a request still waiting outside it). */
  private isSeated(ws: WebSocket): boolean {
    const { playerId } = this.attachmentOf(ws);
    return playerId !== null && this.state !== null && getPlayer(this.state, playerId) !== undefined;
  }

  private welcome(ws: WebSocket, playerId: string, token?: string): void {
    const state = this.state;
    if (state === null) return;
    this.send(ws, {
      type: SERVER_MESSAGE.WELCOME,
      protocol: PROTOCOL_VERSION,
      playerId,
      ...(token === undefined ? {} : { token }),
      epoch: state.epoch,
      serverNow: Date.now(),
    });
    this.sendSnapshot(ws, []);
    this.driveBot();
    const history = this.chat.history();
    if (history.length > 0 && state.settings.chat && state.mode !== ROOM_MODE.LOCAL && state.status !== ROOM_STATUS.ENDED) this.send(ws, { type: SERVER_MESSAGE.CHAT_HISTORY, messages: history });
  }

  // ---------------------------------------------------------------- chat and reactions (memory only)

  /** The sender, or null (with the reason already sent) when chat is not available to them. */
  private chatSender(ws: WebSocket, attachment: Attachment, ref?: string): string | null {
    const state = this.state;
    if (state === null || attachment.playerId === null || getPlayer(state, attachment.playerId) === undefined) {
      this.sendError(ws, ERROR_CODE.NOT_ALLOWED, "Say hello first.", undefined, ref);
      return null;
    }
    if (state.mode === ROOM_MODE.LOCAL || !state.settings.chat) {
      this.sendError(ws, ERROR_CODE.NOT_ALLOWED, state.mode === ROOM_MODE.LOCAL ? "Chat is for rooms where everyone has their own device." : "The host turned chat off.", undefined, ref);
      return null;
    }
    if (state.status === ROOM_STATUS.ENDED) {
      this.sendError(ws, ERROR_CODE.NOT_ALLOWED, "The game is over, so chat is closed.", undefined, ref);
      return null;
    }
    return attachment.playerId;
  }

  private handleChat(ws: WebSocket, attachment: Attachment, ref: string, text: string): void {
    const playerId = this.chatSender(ws, attachment, ref);
    if (playerId === null) return;
    const result = this.chat.post(playerId, text, Date.now());
    if (!result.ok) {
      this.sendError(ws, result.code, result.message, result.reason === null ? undefined : { [ERROR_DETAIL.REASON]: result.reason }, ref);
      return;
    }
    // Only the count and the emoji symbols are kept for the owner's numbers, never the words.
    const symbols = new Map<string, number>();
    for (const symbol of emojiIn(text)) symbols.set(symbol, (symbols.get(symbol) ?? 0) + 1);
    this.track([countOf(STAT_METRIC.CHAT_MESSAGES), ...[...symbols].map(([symbol, count]) => countOf(STAT_METRIC.CHAT_EMOJI, count, symbol))]);
    this.sendChat(playerId, result.message, ref);
    if (this.state !== null) this.botSpeaks(replyTo(this.state, playerId, result.message.text, cryptoRng()));
  }

  private sendChat(playerId: string, message: ChatMessage, ref?: string): void {
    const others = JSON.stringify({ type: SERVER_MESSAGE.CHAT, message } satisfies ServerMessage);
    const mine = JSON.stringify({ type: SERVER_MESSAGE.CHAT, message, ...(ref === undefined ? {} : { ref }) } satisfies ServerMessage);
    for (const socket of this.ctx.getWebSockets()) {
      const other = this.attachmentOf(socket).playerId;
      if (other === null || !this.isSeated(socket)) continue;
      try {
        socket.send(other === playerId ? mine : others);
      } catch {
        // closed meanwhile
      }
    }
  }

  private handleReaction(ws: WebSocket, attachment: Attachment, emoji: ReactionEmoji): void {
    const playerId = this.chatSender(ws, attachment);
    if (playerId === null || !this.chat.allowReaction(playerId, Date.now())) return;
    this.track([countOf(STAT_METRIC.REACTIONS, 1, emoji)]);
    this.sendReaction(playerId, emoji);
  }

  private sendReaction(playerId: string, emoji: ReactionEmoji): void {
    const text = JSON.stringify({ type: SERVER_MESSAGE.REACTION, id: this.chat.nextId(Date.now()), from: playerId, emoji } satisfies ServerMessage);
    for (const socket of this.ctx.getWebSockets()) {
      if (!this.isSeated(socket)) continue;
      try {
        socket.send(text);
      } catch {
        // closed meanwhile
      }
    }
  }

  /**
   * Tells the others that someone is writing their own question. It is a passing hint: nothing is stored and a
   * message that does not fit the turn is dropped without an error. "Stopped" is always passed on.
   */
  private async handleTyping(attachment: Attachment, on: boolean): Promise<void> {
    const state = this.state;
    const from = attachment.playerId;
    if (state === null || from === null || getPlayer(state, from) === undefined || state.mode === ROOM_MODE.LOCAL) return;
    const turn = state.turn;
    if (on && (!state.settings.playerQuestions || turn?.phase !== TURN_PHASE.PROMPT || turn.askedBy != null || turn.targetId === from)) return;
    this.typingUntil = on ? Date.now() + BOT_WAITS_FOR_TYPING_MS : 0;
    const text = JSON.stringify({ type: SERVER_MESSAGE.TYPING, from, on } satisfies ServerMessage);
    for (const socket of this.ctx.getWebSockets()) {
      if (!this.isSeated(socket) || this.attachmentOf(socket).playerId === from) continue;
      try {
        socket.send(text);
      } catch {
        // closed meanwhile
      }
    }
    // The card waits for the question (the engine decides whether it may).
    await this.apply({ type: INPUT_TYPE.HOLD, playerId: from, on });
  }

  // ---------------------------------------------------------------- the computer player

  /** Plans the bot's next move. Called after every change; a move already waiting for the same situation is left alone. */
  private driveBot(): void {
    this.playerNames();
    const move = this.state === null ? null : planMove(this.state, cryptoRng());
    if (move !== null && move.key === this.botKey) return;
    if (this.botTimer !== null) clearTimeout(this.botTimer);
    this.botKey = move?.key ?? null;
    this.botTimer = move === null ? null : setTimeout(() => void this.playBot(move), move.delayMs);
  }

  private async playBot(move: BotMove): Promise<void> {
    this.botTimer = null;
    this.botKey = null;
    const turn = this.state?.turn;
    // Someone is writing a question for the bot: give them time instead of answering over them.
    if (turn?.phase === TURN_PHASE.PROMPT && turn.targetId === move.botId && Date.now() < this.typingUntil) {
      this.botKey = move.key;
      this.botTimer = setTimeout(() => void this.playBot(move), BOT_RECHECK_MS);
      return;
    }
    let command = move.command;
    if (move.ai !== undefined) {
      this.botKey = move.key;
      const words = await this.botAi.line(buildMessages(move.ai, [], new Set(), this.playerNames()));
      // The card may have changed while we waited (skipped, or someone asked their own): plan afresh.
      const still = this.state === null ? null : planMove(this.state, cryptoRng());
      this.botKey = null;
      if (still?.key !== move.key || Date.now() < this.typingUntil) return this.driveBot();
      if (words !== null && command.type === COMMAND_TYPE.TURN_ANSWER) command = { ...command, text: words };
    }
    const result = await this.apply({ type: INPUT_TYPE.COMMAND, actorId: move.botId, command: { ...command, cmdId: `bot-${generatePlayerId()}` } as Command });
    // Refused because things moved on: look again.
    if (!result.ok) this.driveBot();
  }

  /** A bot's words and reaction, after a short "thinking" pause. */
  private botSpeaks(plan: BotSay | null): void {
    if (plan === null) return;
    const timer = setTimeout(async () => {
      this.botTalk.delete(timer);
      // Ask for better words only when they could be posted.
      const asks = plan.ai !== undefined && plan.text !== undefined && this.state?.settings.chat === true && this.state.mode !== ROOM_MODE.LOCAL;
      const bots = new Set(this.state?.players.filter((player) => player.kind === PLAYER_KIND.BOT).map((player) => player.id));
      const words = asks ? await this.botAi.line(buildMessages(plan.ai!, this.chat.history(), bots, this.playerNames())) : null;
      const state = this.state;
      // The same rules as people: no chat on a shared screen, when the host turned it off, or after the game.
      if (state === null || state.mode === ROOM_MODE.LOCAL || !state.settings.chat || getPlayer(state, plan.botId) === undefined) return;
      if (plan.emoji !== undefined) this.sendReaction(plan.botId, plan.emoji);
      if (plan.text === undefined) return;
      const posted = this.chat.post(plan.botId, words ?? plan.text, Date.now());
      if (posted.ok) this.sendChat(plan.botId, posted.message);
    }, plan.delayMs);
    this.botTalk.add(timer);
  }

  /** Null run = written lines only: the AI is switched off or not available here. */
  private newBotAi(): BotAi {
    const ai = this.env.BOT_AI_ENABLED === ENV_FLAG.ON ? this.env.AI : undefined;
    const run: AiRun | null = ai === undefined ? null : (model, input) => (ai.run as unknown as AiRun).call(ai, model, input);
    return new BotAi(run, Date.now, AI_TIMEOUT_MS, {
      used: this.ctx.storage.kv.get<number>(AI_CALLS_KEY) ?? 0,
      save: (used) => this.ctx.storage.kv.put(AI_CALLS_KEY, used),
    });
  }

  /** People's nicknames, which are taken out of anything sent to the AI service. */
  private playerNames(): string[] {
    for (const player of this.state?.players ?? []) if (player.kind !== PLAYER_KIND.BOT) this.seenNames.add(player.nickname);
    return [...this.seenNames];
  }

  private stopBot(): void {
    if (this.botTimer !== null) clearTimeout(this.botTimer);
    for (const timer of this.botTalk) clearTimeout(timer);
    this.botTalk.clear();
    this.botTimer = null;
    this.botKey = null;
    this.typingUntil = 0;
  }

  // ---------------------------------------------------------------- the one place state changes

  private engineContext() {
    return {
      now: Date.now(),
      rng: cryptoRng(),
      prompts: PROMPT_CATALOG,
      newId: generatePlayerId,
    };
  }

  /**
   * Runs one input through the engine and, if it changed anything, writes it to SQLite BEFORE it becomes
   * the live state. A failed write rejects the input with SERVICE_DEGRADED and leaves everything as it was.
   * Everything up to the first `await` is synchronous.
   */
  private async apply(input: EngineInput, joinToken?: TokenRecord): Promise<ApplyResult> {
    const state = this.state;
    if (state === null) return { ok: false, error: { code: ERROR_CODE.ROOM_NOT_FOUND, message: "No such room." } };
    const result = reduce(state, input, this.engineContext());
    if (!result.ok) return { ok: false, error: result.error };

    let expired = false;
    let closeCode: CloseCode = CLOSE_CODES.ROOM_CLOSED;
    if (result.changed) {
      expired = result.effects.some((effect) => effect.type === EFFECT_TYPE.EXPIRED);
      // A game that reaches its last turn stays open so everyone can see and share the results; only the host pressing End game closes the room.
      const hostEnded = input.type === INPUT_TYPE.COMMAND && input.command.type === COMMAND_TYPE.GAME_END;
      if (!expired && CLOSE_ROOM_WHEN_GAME_ENDS && hostEnded && result.state.status === ROOM_STATUS.ENDED) {
        expired = true;
        closeCode = CLOSE_CODES.GAME_ENDED;
      }
      if (!expired) {
        const tokens = this.nextTokens(result.state, result.effects, joinToken);
        try {
          this.store.save(result.state, tokens);
        } catch (error) {
          console.error("apply: could not save the room", error);
          return {
            ok: false,
            error: { code: ERROR_CODE.SERVICE_DEGRADED, message: "The server could not save that. Please try again." },
          };
        }
        this.tokens = tokens;
      }
      this.state = result.state;
    }
    this.runEffects(result.effects);
    if (result.changed) this.track(statsFrom(result.effects, result.state));
    if (result.changed && !expired) this.broadcast(noticesOf(result.effects));
    if (result.changed && !expired) this.syncListing();
    if (result.changed && !expired) {
      // The game-over words still go out: the room stays open for the results.
      this.botSpeaks(banter(state, result.state, cryptoRng()));
      this.driveBot();
    }
    if (expired) {
      await this.destroy(closeCode);
    } else {
      await this.arm();
    }
    return result;
  }

  /** Token records after this change: a joiner gets theirs, players who left lose theirs. */
  private nextTokens(state: RoomState, effects: readonly Effect[], joinToken: TokenRecord | undefined): TokenMap {
    const tokens: TokenMap = new Map();
    // People waiting outside an open room keep their token too: it becomes their seat key if the host lets them in.
    for (const id of [...state.players.map((player) => player.id), ...state.joinRequests.map((request) => request.id)]) {
      const existing = this.tokens.get(id);
      if (existing !== undefined) tokens.set(id, existing);
    }
    for (const effect of effects) {
      if (effect.type === EFFECT_TYPE.JOINED && joinToken !== undefined) tokens.set(effect.playerId, joinToken);
      if (effect.type === EFFECT_TYPE.QUEUED && joinToken !== undefined) tokens.set(effect.requestId, joinToken);
    }
    return tokens;
  }

  /** Keeps the list of open rooms in step with this room. Only told when what the list shows has changed. */
  private syncListing(): void {
    const state = this.state;
    if (state === null || !state.isPublic) return;
    const entry = listingFor(state);
    const key = entry === null ? "" : JSON.stringify(entry);
    if (key === this.listedAs) return;
    this.listedAs = key;
    updateListing(this.env, this.ctx, state.code, entry);
  }

  /** Sends usage counts for the owner; never delays or breaks the game (see `trackStats`). */
  private track(events: readonly StatEvent[]): void {
    trackStats(this.env, this.ctx, events);
  }

  private runEffects(effects: readonly Effect[]): void {
    for (const effect of effects) {
      if (effect.type !== EFFECT_TYPE.DISCONNECT) continue;
      for (const ws of this.ctx.getWebSockets()) {
        if (this.attachmentOf(ws).playerId === effect.playerId) this.closeQuietly(ws, effect.closeCode);
      }
    }
  }

  /** Tells everyone the room is over, then deletes all of its data and its alarm. */
  private async destroy(closeCode: CloseCode = CLOSE_CODES.ROOM_CLOSED): Promise<void> {
    if (this.state?.isPublic === true) updateListing(this.env, this.ctx, this.state.code, null);
    this.listedAs = null;
    for (const ws of this.ctx.getWebSockets()) {
      this.send(ws, { type: SERVER_MESSAGE.ROOM_CLOSED });
      this.closeQuietly(ws, closeCode);
    }
    this.stopBot();
    this.state = null;
    this.chat = new ChatHub();
    this.seenNames.clear();
    this.tokens = new Map();
    this.armedAt = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.botAi = this.newBotAi();
  }

  // ---------------------------------------------------------------- alarm

  /**
   * Makes sure the single alarm fires no later than the next deadline. It is only ever moved earlier
   * here (each `setAlarm` costs a row write); a stale, too-early alarm just ticks harmlessly and the
   * handler re-arms for the real next deadline.
   */
  private async arm(): Promise<void> {
    const state = this.state;
    if (state === null) return;
    const candidates: number[] = [];
    const engineNext = nextDeadline(state);
    if (engineNext !== null) candidates.push(engineNext);
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = this.attachmentOf(ws);
      if (ws.readyState === SOCKET_OPEN && attachment.playerId === null) candidates.push(attachment.connectedAt + HELLO_TIMEOUT_MS);
    }
    if (candidates.length === 0) return;
    const target = Math.min(...candidates);
    if (this.armedAt === null || target < this.armedAt) {
      this.armedAt = target;
      await this.ctx.storage.setAlarm(target);
    }
  }

  // ---------------------------------------------------------------- presence

  /** After a wake-up, make each device player's online flag match whether a live socket exists. */
  private async reconcilePresence(): Promise<void> {
    const state = this.state;
    if (state === null) return;
    const connected = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      const { playerId } = this.attachmentOf(ws);
      if (playerId !== null) connected.add(playerId);
    }
    for (const player of state.players) {
      if (player.kind === PLAYER_KIND.DEVICE && player.online !== connected.has(player.id)) {
        await this.apply({ type: INPUT_TYPE.PRESENCE, playerId: player.id, online: connected.has(player.id) });
      }
    }
    // A request whose page closed while the room was asleep is no longer asking.
    for (const request of state.joinRequests) {
      if (!connected.has(request.id)) await this.apply({ type: INPUT_TYPE.PRESENCE, playerId: request.id, online: false });
    }
  }

  private async onSocketGone(ws: WebSocket): Promise<void> {
    const { playerId } = this.attachmentOf(ws);
    if (playerId === null || this.state === null) return;
    const stillConnected = this.ctx
      .getWebSockets()
      .some((other) => other !== ws && other.readyState === SOCKET_OPEN && this.attachmentOf(other).playerId === playerId);
    if (!stillConnected) await this.apply({ type: INPUT_TYPE.PRESENCE, playerId, online: false });
  }

  // ---------------------------------------------------------------- sending

  /**
   * Whether one more connection fits. A full room drops its oldest connection that never said who it is, so
   * strangers holding silent sockets (an open room's code is public) cannot keep players from getting back in.
   */
  private makeRoomForSocket(limit: number): boolean {
    const all = this.ctx.getWebSockets();
    // Dropped sockets linger while they close, so they need their own ceiling.
    if (all.length >= limit * CLOSING_SOCKETS_FACTOR) return false;
    const open = all.filter((ws) => ws.readyState === SOCKET_OPEN);
    if (open.length < limit) return true;
    const silent = open
      .filter((ws) => this.attachmentOf(ws).playerId === null)
      .sort((a, b) => this.attachmentOf(a).connectedAt - this.attachmentOf(b).connectedAt)[0];
    if (silent === undefined) return false;
    this.closeQuietly(silent, CLOSE_CODES.HELLO_TIMEOUT);
    return true;
  }

  private attachmentOf(ws: WebSocket): Attachment {
    const value = ws.deserializeAttachment() as Attachment | null;
    return value ?? { playerId: null, connectedAt: Date.now() };
  }

  private withinRateLimit(ws: WebSocket): boolean {
    const now = Date.now();
    let limiter = this.limiters.get(ws);
    if (limiter === undefined) {
      limiter = { bucket: new TokenBucket(MESSAGE_BURST, MESSAGES_PER_SECOND, now), strikes: 0 };
      this.limiters.set(ws, limiter);
    }
    if (limiter.bucket.take(now)) {
      limiter.strikes = 0;
      return true;
    }
    limiter.strikes += 1;
    if (limiter.strikes >= MAX_RATE_STRIKES) {
      this.closeQuietly(ws, CLOSE_CODES.ABUSE);
    } else {
      this.sendError(ws, ERROR_CODE.RATE_LIMITED, "You are sending too fast.");
    }
    return false;
  }

  private send(ws: WebSocket, message: ServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // the socket closed while we were answering
    }
  }

  private sendError(ws: WebSocket, code: ErrorCode, message: string, details?: Record<string, unknown>, cmdId?: string): void {
    this.send(ws, {
      type: SERVER_MESSAGE.ERROR,
      code,
      message,
      ...(details === undefined ? {} : { details }),
      ...(cmdId === undefined ? {} : { cmdId }),
    });
  }

  private sendSnapshot(ws: WebSocket, notices: Notice[]): void {
    const state = this.state;
    if (state === null) return;
    const now = Date.now();
    const forHost = state.hostId !== null && this.attachmentOf(ws).playerId === state.hostId;
    this.send(ws, { type: SERVER_MESSAGE.SNAPSHOT, v: state.version, room: buildSnapshot(state, now, forHost), notices });
  }

  /** The same snapshot to every connected player, built and serialised once; the host gets a second copy that also carries their own questions. */
  private broadcast(notices: Notice[]): void {
    const state = this.state;
    if (state === null) return;
    const now = Date.now();
    const serialise = (forHost: boolean) =>
      JSON.stringify({ type: SERVER_MESSAGE.SNAPSHOT, v: state.version, room: buildSnapshot(state, now, forHost), notices } satisfies ServerMessage);
    const everyone = serialise(false);
    const hostCopy = state.customQuestions.length > 0 || state.joinRequests.length > 0 ? serialise(true) : everyone;
    for (const ws of this.ctx.getWebSockets()) {
      const { playerId } = this.attachmentOf(ws);
      if (playerId === null || getPlayer(state, playerId) === undefined) continue;
      try {
        ws.send(playerId === state.hostId ? hostCopy : everyone);
      } catch {
        // closed meanwhile
      }
    }
  }

  private closeQuietly(ws: WebSocket, code: CloseCode): void {
    try {
      ws.close(code, CLOSE_REASON);
    } catch {
      // already closed
    }
  }
}

const fail = (code: ErrorCode, message: string): { ok: false; error: ProtocolError } => ({ ok: false, error: { code, message } });

/** What one accepted change means for the owner's numbers: new players, a game starting, a game ending. */
function statsFrom(effects: readonly Effect[], state: RoomState): StatEvent[] {
  const events: StatEvent[] = [];
  let joins = 0;
  for (const effect of effects) {
    if (effect.type === EFFECT_TYPE.JOINED) joins += 1;
    if (effect.type !== EFFECT_TYPE.NOTICE) continue;
    if (effect.code === NOTICE_CODE.GAME_STARTED) {
      events.push(countOf(STAT_METRIC.GAMES_STARTED), countOf(STAT_METRIC.PLAYERS_IN_GAMES, state.players.filter((player) => player.kind !== PLAYER_KIND.BOT).length));
    }
    if (effect.code === NOTICE_CODE.GAME_ENDED) events.push(countOf(STAT_METRIC.GAMES_ENDED));
  }
  if (joins > 0) events.push(countOf(STAT_METRIC.JOINS, joins));
  return events;
}

function noticesOf(effects: readonly Effect[]): Notice[] {
  const notices: Notice[] = [];
  for (const effect of effects) {
    if (effect.type === EFFECT_TYPE.NOTICE) {
      notices.push(effect.params === undefined ? { code: effect.code } : { code: effect.code, params: effect.params });
    }
  }
  return notices;
}
