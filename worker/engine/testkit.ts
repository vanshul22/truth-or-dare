import { DECK_IDS, DECKS } from "@shared/game/decks";
import { createPromptProvider, PROMPT_TYPES, type Prompt, type PromptProvider } from "@shared/game/prompts";
import { seededRng, type Rng } from "@shared/game/rng";
import type { RoomMode, SettingsPatch } from "@shared/game/settings";
import type { Command } from "@shared/protocol/commands";
import { createRoom } from "./state";
import { reduce } from "./reducer";
import type { Effect, EngineContext, EngineInput, EngineResult, Player, RoomState } from "./types";

/** A small but complete prompt catalogue: every deck, type and difficulty, plus an 18+ pool where decks have one. */
export function fixturePrompts(perCombination = 3): Prompt[] {
  const prompts: Prompt[] = [];
  for (const deck of DECK_IDS) {
    const info = DECKS[deck];
    for (const difficulty of info.difficulties) {
      for (const type of PROMPT_TYPES) {
        for (let i = 0; i < perCombination; i++) {
          prompts.push({
            id: `${deck}/${type}/${difficulty}/${i}`,
            deck,
            type,
            difficulty,
            setting: "any",
            audience: info.adultOnly ? "adult" : "all",
            minPlayers: 2,
            text: `${deck} ${type} ${difficulty} #${i}`,
          });
        }
        if (info.hasAdultPool) {
          prompts.push({
            id: `${deck}/${type}/${difficulty}/adult`,
            deck,
            type,
            difficulty,
            setting: "any",
            audience: "adult",
            minPlayers: 2,
            text: `${deck} ${type} ${difficulty} adult`,
          });
        }
      }
    }
  }
  return prompts;
}

export type TestGameOptions = {
  mode?: RoomMode;
  isAdult?: boolean;
  settings?: SettingsPatch;
  seed?: number;
  prompts?: readonly Prompt[];
  startAt?: number;
  hostName?: string;
};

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
        code: "K7M2QX",
        epoch: "epoch-1",
        mode: options.mode ?? "remote",
        isAdult: options.isAdult ?? false,
        hostNickname: options.hostName ?? "Host",
        hostDeviceHash: "device-host",
        ageAttested: options.isAdult ?? false,
        ...(options.settings ? { settings: options.settings } : {}),
      },
      this.ctx(),
    );
    if (!created.ok) throw new Error(`createRoom failed: ${created.error.code} ${created.error.message}`);
    this.state = created.state;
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

  command(actorId: string, type: Command["type"], extra: Record<string, unknown> = {}): EngineResult {
    const isTurnCommand = type.startsWith("turn.");
    const body = {
      type,
      cmdId: `cmd-${String(++this.cmdCounter).padStart(6, "0")}`,
      ...(isTurnCommand && this.state.turn ? { turnId: this.state.turn.id } : {}),
      ...extra,
    };
    return this.run({ type: "command", actorId, command: body as unknown as Command });
  }

  /** The same command object sent again (a client retry). */
  resend(actorId: string, command: Command): EngineResult {
    return this.run({ type: "command", actorId, command });
  }

  join(nickname: string, deviceHash: string | null = `device-${nickname}`, ageAttested = this.state.isAdult): EngineResult {
    return this.run({ type: "join", nickname, deviceHash, ageAttested });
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
    return this.run({ type: "presence", playerId, online });
  }

  tick(): EngineResult {
    return this.run({ type: "tick" });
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
    const result = this.command(this.hostId, "game.start");
    if (!result.ok) throw new Error(`start failed: ${result.error.code} ${result.error.message}`);
  }

  /** Spins (as the host) and waits until the reveal; returns the target. */
  spinAndReveal(): Player {
    const spun = this.command(this.hostId, "turn.spin");
    if (!spun.ok) throw new Error(`spin failed: ${spun.error.code} ${spun.error.message}`);
    const spin = this.state.turn!.spin!;
    this.now = spin.revealAt;
    this.tick();
    return this.player(this.state.turn!.targetId!);
  }

  /** Plays one whole turn to the given outcome and returns who played. */
  playTurn(outcome: "done" | "passed" = "done", promptType: "truth" | "dare" = "truth"): Player {
    const target = this.spinAndReveal();
    if (outcome === "passed") {
      this.must(this.command(target.id, "turn.pass"));
      return target;
    }
    this.must(this.command(target.id, "turn.choose", { promptType }));
    this.must(this.command(target.id, "turn.done"));
    return target;
  }

  must(result: EngineResult): void {
    if (!result.ok) throw new Error(`expected success, got ${result.error.code}: ${result.error.message}`);
  }
}
