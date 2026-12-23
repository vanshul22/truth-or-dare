import {
  PROMPT_TYPE,
  ROOM_MODE,
  TURN_OUTCOME,
  type PromptType,
  type RoomMode,
} from "@shared/game/enums";
import { createPromptProvider, type Prompt, type PromptProvider } from "@shared/game/prompts";
import { seededRng, type Rng } from "@shared/game/rng";
import type { SettingsPatch } from "@shared/game/settings";
import { COMMAND_TYPE, TURN_COMMAND_TYPES, type Command, type CommandType } from "@shared/protocol/commands";
import { INPUT_TYPE } from "./enums";
import { reduce } from "./reducer";
import { createRoom } from "./state";
import type { Effect, EngineContext, EngineInput, EngineResult, Player, RoomState } from "./types";

import { placeholderPrompts } from "../prompts/placeholder";

export const fixturePrompts = placeholderPrompts;

export type TestGameOptions = {
  mode?: RoomMode;
  isAdult?: boolean;
  /** An open room (strangers ask to join; the host lets them in). */
  isPublic?: boolean;
  settings?: SettingsPatch;
  seed?: number;
  prompts?: readonly Prompt[];
  startAt?: number;
  hostName?: string;
};

const TEST_ROOM_CODE = "K7M2QX";
const TEST_EPOCH = "epoch-1";
const HOST_DEVICE = "device-host";

/** Drives the pure engine with a fake clock, seeded randomness and sequential ids. */
export class TestGame {
  state: RoomState;
  now: number;
  readonly rng: Rng;
  readonly provider: PromptProvider;
  readonly hostId: string;
  private idCounter = 0;
  private cmdCounter = 0;
  /** Effects of the most recent accepted input. */
  lastEffects: Effect[] = [];

  constructor(options: TestGameOptions = {}) {
    this.now = options.startAt ?? 1_000_000;
    this.rng = seededRng(options.seed ?? 1);
    this.provider = createPromptProvider(options.prompts ?? fixturePrompts());
    const created = createRoom(
      {
        code: TEST_ROOM_CODE,
        epoch: TEST_EPOCH,
        mode: options.mode ?? ROOM_MODE.REMOTE,
        isAdult: options.isAdult ?? false,
        isPublic: options.isPublic ?? false,
        hostNickname: options.hostName ?? "Host",
        hostDeviceHash: HOST_DEVICE,
        ageAttested: (options.isAdult ?? false) || (options.isPublic ?? false),
        ...(options.settings ? { settings: options.settings } : {}),
      },
      this.ctx(),
    );
    if (!created.ok) throw new Error(`createRoom failed: ${created.error.code} ${created.error.message}`);
    this.state = created.state;
    // Tests that pass many times (the simulations) must not run into the allowance unless they ask for it. The real choices stop at 5; engine state can hold more.
    if (options.settings?.passesPerGame === undefined) this.state.settings.passesPerGame = 1_000_000 as typeof this.state.settings.passesPerGame;
    // Likewise for the game length: long simulations must not end on the default.
    if (options.settings?.totalTurns === undefined) this.state.settings.totalTurns = 1_000_000 as typeof this.state.settings.totalTurns;
    this.hostId = created.hostId;
  }

  newId = (): string => `p${++this.idCounter}`;

  ctx(): EngineContext {
    return { now: this.now, rng: this.rng, prompts: this.provider, newId: this.newId };
  }

  advance(ms: number): void {
    this.now += ms;
  }

  /** Applies an input; the game's state moves forward only when the engine accepts it. */
  run(input: EngineInput): EngineResult {
    const result = reduce(this.state, input, this.ctx());
    if (result.ok) {
      this.state = result.state;
      this.lastEffects = result.effects;
    }
    return result;
  }

  command(actorId: string, type: CommandType, extra: Record<string, unknown> = {}): EngineResult {
    const body = {
      type,
      cmdId: `cmd-${String(++this.cmdCounter).padStart(6, "0")}`,
      ...(TURN_COMMAND_TYPES.includes(type) && this.state.turn ? { turnId: this.state.turn.id } : {}),
      ...extra,
    };
    return this.run({ type: INPUT_TYPE.COMMAND, actorId, command: body as unknown as Command });
  }

  /** The same command object sent again (a client retry). */
  resend(actorId: string, command: Command): EngineResult {
    return this.run({ type: INPUT_TYPE.COMMAND, actorId, command });
  }

  join(nickname: string, deviceHash: string | null = `device-${nickname}`, ageAttested = this.state.isAdult || this.state.isPublic): EngineResult {
    return this.run({ type: INPUT_TYPE.JOIN, nickname, deviceHash, ageAttested });
  }

  /** Joins `count` more devices and returns their player ids. */
  addPlayers(count: number, prefix = "Guest"): string[] {
    const ids: string[] = [];
    for (let i = 1; i <= count; i++) {
      const before = this.state.players.length;
      const result = this.join(`${prefix}${before + 1}`);
      if (!result.ok) throw new Error(`join failed: ${result.error.code}`);
      ids.push(this.state.players[this.state.players.length - 1]!.id);
    }
    return ids;
  }

  presence(playerId: string, online: boolean): EngineResult {
    return this.run({ type: INPUT_TYPE.PRESENCE, playerId, online });
  }

  tick(): EngineResult {
    return this.run({ type: INPUT_TYPE.TICK });
  }

  /** Moves the clock forward and fires the deadline handler, as the Durable Object's alarm would. */
  advanceAndTick(ms: number): EngineResult {
    this.advance(ms);
    return this.tick();
  }

  player(id: string): Player {
    const player = this.state.players.find((candidate) => candidate.id === id);
    if (!player) throw new Error(`no player ${id}`);
    return player;
  }

  /** Starts the game (host command). */
  start(): void {
    this.must(this.command(this.hostId, COMMAND_TYPE.GAME_START));
  }

  /** Spins (as the host) and waits until the reveal; returns the target. */
  spinAndReveal(): Player {
    this.must(this.command(this.hostId, COMMAND_TYPE.TURN_SPIN));
    const spin = this.state.turn!.spin!;
    this.now = spin.revealAt;
    this.tick();
    return this.player(this.state.turn!.targetId!);
  }

  /** Plays one whole turn to the given outcome and returns who played. */
  playTurn(outcome: typeof TURN_OUTCOME.DONE | typeof TURN_OUTCOME.PASSED = TURN_OUTCOME.DONE, promptType: PromptType = PROMPT_TYPE.TRUTH): Player {
    const target = this.spinAndReveal();
    if (outcome === TURN_OUTCOME.PASSED) {
      this.must(this.command(target.id, COMMAND_TYPE.TURN_PASS));
      return target;
    }
    this.must(this.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType }));
    this.must(this.command(target.id, COMMAND_TYPE.TURN_DONE));
    return target;
  }

  must(result: EngineResult): void {
    if (!result.ok) throw new Error(`expected success, got ${result.error.code}: ${result.error.message}`);
  }
}
