import { Emitter } from "@/realtime/emitter";
import { CONNECTION, END_REASON } from "@/realtime/constants";
import type { ReactionEmoji } from "../../../shared/game/chat";
import { INITIAL_CLIENT_STATE, RoomClient, type ChatSendResult, type ClientDeps, type CommandInput, type CommandResult, type Entry, type Identity } from "@/realtime/roomClient";
import { TAB_STATE, TabGuard, type TabGuardDeps, type TabState } from "@/realtime/tabGuard";
import type { ClientState } from "@/realtime/roomClient";
import type { RoomSession } from "../entry/session";
import { photoUrl, putPhoto, type PhotoData, type PhotoUploadOutcome } from "./photoApi";

/** What the controller needs from this browser's storage. Injected so it can be tested. */
export type SeatPersistence = {
  remember(session: RoomSession): void;
  forget(code: string): void;
  /** Called once the join intent has been used up. */
  clearIntent(): void;
};

export type ControllerOptions = {
  baseUrl: string;
  code: string;
  deviceId: string;
  entry: Entry;
  /** The stored seat, when coming back to one. */
  session: RoomSession | null;
  persistence: SeatPersistence;
  clientDeps: ClientDeps;
  tabDeps: TabGuardDeps;
  /** For the one request this class makes itself; the phone app adds its origin here. */
  fetcher?: typeof fetch;
};

export type ControllerState = { tab: TabState; client: ClientState };

/**
 * Everything one room page needs, in one place: the tab guard decides whether this tab may connect, the
 * client holds the live connection, and this class keeps the stored seat details in step with both.
 */
export class RoomController extends Emitter<ControllerState> {
  private readonly client: RoomClient;
  private readonly guard: TabGuard;
  private session: RoomSession | null;
  private unsubscribe: Array<() => void> = [];

  constructor(private readonly options: ControllerOptions) {
    super({ tab: TAB_STATE.STARTING, client: INITIAL_CLIENT_STATE });
    this.session = options.session;
    this.client = new RoomClient(
      optionsToClient(options, (identity) => this.onIdentity(identity)),
      options.clientDeps,
    );
    this.guard = new TabGuard(options.code, options.tabDeps);
  }

  start(): void {
    this.unsubscribe.push(this.guard.subscribe(() => this.onTab()), this.client.subscribe(() => this.onClient()));
    this.guard.start();
    this.onTab();
  }

  stop(): void {
    for (const off of this.unsubscribe) off();
    this.unsubscribe = [];
    this.guard.stop();
    this.client.stop();
  }

  send(command: CommandInput): Promise<CommandResult> {
    return this.client.send(command);
  }

  /** Where to load a player's photo from. */
  photoUrlFor(playerId: string, rev: number): string {
    return photoUrl(this.options.baseUrl, this.options.code, playerId, rev);
  }

  /** Sends a (already shrunk) photo for this device's player, or for a shared-screen seat it controls. */
  async uploadPhoto(playerId: string, blob: PhotoData): Promise<PhotoUploadOutcome> {
    const session = this.session;
    if (session === null) return { ok: false, message: "You are not in the room yet." };
    const outcome = await putPhoto({ baseUrl: this.options.baseUrl, code: this.options.code, actorId: session.playerId, token: session.token, playerId, blob, fetcher: this.options.fetcher });
    return outcome.ok ? { ok: true } : outcome;
  }

  /** Leaves the room for good and forgets the seat. */
  async leave(): Promise<void> {
    await this.client.leave();
    this.options.persistence.forget(this.options.code);
  }

  /** "Use here": this tab takes the connection from another tab of the same browser. */
  takeOver(): void {
    this.guard.takeOver();
  }

  /** After another device took the seat, or the server could not be reached. */
  reconnect(): void {
    this.client.reconnect();
  }

  notifyVisible(visible: boolean): void {
    this.client.notifyVisible(visible);
  }

  notifyOnline(): void {
    this.client.notifyOnline();
  }

  sendChat(text: string): Promise<ChatSendResult> {
    return this.client.sendChat(text);
  }

  sendReaction(emoji: ReactionEmoji): void {
    this.client.sendReaction(emoji);
  }

  sendTyping(on: boolean): void {
    this.client.sendTyping(on);
  }

  dismissNotices(throughId: number): void {
    this.client.dismissNotices(throughId);
  }

  dismissProblem(): void {
    this.client.dismissProblem();
  }

  private onTab(): void {
    const tab = this.guard.getState().state;
    if (tab === TAB_STATE.ACTIVE) this.client.start();
    else if (tab === TAB_STATE.OTHER_TAB) this.client.stop();
    this.set({ tab });
  }

  private onClient(): void {
    const client = this.client.getState();
    this.syncStoredSeat(client);
    this.set({ client });
  }

  private onIdentity(identity: Identity): void {
    this.session = { code: this.options.code, playerId: identity.playerId, token: identity.token, epoch: identity.epoch, isHost: false };
    this.options.persistence.remember(this.session);
    this.options.persistence.clearIntent();
  }

  /** Forgets seats that are gone and keeps the stored "I am the host" flag right after a host change. */
  private syncStoredSeat(client: ClientState): void {
    const { persistence, code } = this.options;
    if (client.connection === CONNECTION.ENDED) {
      persistence.clearIntent();
      switch (client.endReason) {
        case END_REASON.KICKED:
        case END_REASON.ROOM_CLOSED:
        case END_REASON.GAME_ENDED:
        case END_REASON.SEAT_GONE:
        case END_REASON.LEFT:
          persistence.forget(code);
          this.session = null;
          break;
      }
      return;
    }
    const { room, playerId } = client;
    if (this.session === null || room === null || playerId === null || playerId !== this.session.playerId) return;
    const isHost = room.hostId === playerId;
    if (isHost !== this.session.isHost) {
      this.session = { ...this.session, isHost };
      persistence.remember(this.session);
    }
  }
}

function optionsToClient(options: ControllerOptions, onIdentity: (identity: Identity) => void) {
  return { baseUrl: options.baseUrl, code: options.code, deviceId: options.deviceId, entry: options.entry, onIdentity };
}
