import { DECKS, isDeckAllowed } from "../game/decks";
import {
  DECK_ID,
  DECK_IDS,
  PROMPT_AUDIENCE,
  PROMPT_SETTING,
  PROMPT_TYPE,
  ROOM_MODE,
  type DeckId,
  type Difficulty,
  type PromptSetting,
  type PromptType,
  type RoomMode,
} from "../game/enums";
import { MIN_PLAYERS } from "../game/constants";
import { matchingPrompts, PROMPT_TYPES, type Prompt } from "../game/prompts";
import { ISSUE_CODE, SEVERITY, type Issue } from "./issues";

/** What the launch library must contain (PROJECT.md §8). Checked only in launch mode, so the library can grow towards it. */
export const LAUNCH_TARGETS: Readonly<Record<DeckId, { base: number; adult: number }>> = {
  [DECK_ID.FRIENDS_NORMAL]: { base: 110, adult: 0 },
  [DECK_ID.FRIENDS_BOLD]: { base: 150, adult: 40 },
  [DECK_ID.COUPLES_LOVE]: { base: 110, adult: 0 },
  [DECK_ID.COUPLES_BOLD]: { base: 0, adult: 150 },
  [DECK_ID.OPPOSITE_GENDER_FRIENDS]: { base: 110, adult: 40 },
  [DECK_ID.GROUP_NORMAL]: { base: 110, adult: 0 },
  [DECK_ID.GROUP_BOLD]: { base: 150, adult: 40 },
  [DECK_ID.ICEBREAKERS]: { base: 110, adult: 0 },
  [DECK_ID.OFFICE_MATES]: { base: 110, adult: 0 },
  [DECK_ID.GETTING_TO_KNOW]: { base: 110, adult: 0 },
};
/** Truths and dares may each be at most this share of a pool (and so at least 1 minus this). */
export const MAX_TYPE_SHARE = 0.6;
/** Each (type, difficulty) cell of a deck's main pool needs at least this many prompts at launch. */
export const MIN_PER_CELL = 4;

export type Counts = Record<PromptType, number>;
export type DeckSummary = {
  deck: DeckId;
  /** The deck's main pool: `all` prompts, or `adult` prompts for an 18+ deck. */
  base: Counts;
  /** The extra 18+ pool of a deck that has one. */
  adult: Counts;
  setting: Record<PromptSetting, number>;
  /** Main-pool counts per difficulty and type. */
  cells: Partial<Record<Difficulty, Counts>>;
};

const emptyCounts = (): Counts => ({ [PROMPT_TYPE.TRUTH]: 0, [PROMPT_TYPE.DARE]: 0 });
const total = (counts: Counts) => counts.truth + counts.dare;

export function summarize(prompts: readonly Prompt[]): DeckSummary[] {
  return DECK_IDS.map((deck) => {
    const info = DECKS[deck];
    const summary: DeckSummary = {
      deck,
      base: emptyCounts(),
      adult: emptyCounts(),
      setting: { [PROMPT_SETTING.ANY]: 0, [PROMPT_SETTING.IN_PERSON]: 0, [PROMPT_SETTING.REMOTE]: 0 },
      cells: {},
    };
    for (const prompt of prompts) {
      if (prompt.deck !== deck) continue;
      summary.setting[prompt.setting]++;
      const isExtraPool = prompt.audience === PROMPT_AUDIENCE.ADULT && !info.adultOnly;
      if (isExtraPool) {
        summary.adult[prompt.type]++;
        continue;
      }
      summary.base[prompt.type]++;
      const cell = (summary.cells[prompt.difficulty] ??= emptyCounts());
      cell[prompt.type]++;
    }
    return summary;
  });
}

export type CoverageHole = {
  deck: DeckId;
  isAdultRoom: boolean;
  mode: RoomMode;
  type: PromptType;
  difficulty: Difficulty;
};

const MODES = Object.values(ROOM_MODE);

/**
 * Every situation in which the engine would find no prompt: a deck the room may use, one chosen
 * difficulty, a truth or a dare, any room mode, the smallest possible group. Uses the real selector.
 */
export function findCoverageHoles(prompts: readonly Prompt[]): CoverageHole[] {
  const holes: CoverageHole[] = [];
  for (const deck of DECK_IDS) {
    for (const isAdultRoom of [false, true]) {
      if (!isDeckAllowed(deck, isAdultRoom)) continue;
      for (const mode of MODES) {
        for (const type of PROMPT_TYPES) {
          for (const difficulty of DECKS[deck].difficulties) {
            const pool = matchingPrompts(prompts, {
              deck,
              difficulties: [difficulty],
              type,
              isAdult: isAdultRoom,
              mode,
              playerCount: MIN_PLAYERS,
              usedIds: new Set(),
            });
            if (pool.length === 0) holes.push({ deck, isAdultRoom, mode, type, difficulty });
          }
        }
      }
    }
  }
  return holes;
}

/** The problems that stop a library from shipping: missing volume, lopsided truth/dare split, thin cells, holes. */
export function checkLaunchReadiness(prompts: readonly Prompt[]): Issue[] {
  const issues: Issue[] = [];
  const error = (code: Issue["code"], where: string, message: string): number =>
    issues.push({ code, severity: SEVERITY.ERROR, where, message });

  for (const summary of summarize(prompts)) {
    const info = DECKS[summary.deck];
    const target = LAUNCH_TARGETS[summary.deck];
    const baseTarget = info.adultOnly ? target.adult : target.base;
    const baseCount = total(summary.base);
    if (baseCount < baseTarget) {
      error(ISSUE_CODE.BELOW_LAUNCH_TARGET, summary.deck, `Main pool has ${baseCount} prompts, the launch target is ${baseTarget}.`);
    }
    const adultCount = total(summary.adult);
    if (adultCount < target.adult && !info.adultOnly) {
      error(ISSUE_CODE.BELOW_LAUNCH_TARGET, summary.deck, `18+ pool has ${adultCount} prompts, the launch target is ${target.adult}.`);
    }
    const pools: [string, Counts][] = [["main", summary.base]];
    if (info.hasAdultPool) pools.push(["18+", summary.adult]);
    for (const [label, counts] of pools) {
      const size = total(counts);
      if (size === 0) continue;
      const largestShare = Math.max(counts.truth, counts.dare) / size;
      if (largestShare > MAX_TYPE_SHARE) {
        error(ISSUE_CODE.UNBALANCED_TYPES, summary.deck, `${label} pool is ${counts.truth} truths to ${counts.dare} dares; neither may exceed ${MAX_TYPE_SHARE * 100}%.`);
      }
    }
    for (const difficulty of info.difficulties) {
      for (const type of PROMPT_TYPES) {
        const count = summary.cells[difficulty]?.[type] ?? 0;
        if (count < MIN_PER_CELL) {
          error(ISSUE_CODE.THIN_CELL, summary.deck, `Only ${count} ${difficulty} ${type}s in the main pool (need ${MIN_PER_CELL}).`);
        }
      }
    }
  }

  for (const hole of findCoverageHoles(prompts)) {
    const room = hole.isAdultRoom ? "18+" : "all-ages";
    error(
      ISSUE_CODE.COVERAGE_HOLE,
      hole.deck,
      `No ${hole.difficulty} ${hole.type} for a ${room} ${hole.mode} room: the game would have nothing to show.`,
    );
  }
  return issues;
}

/** A plain-text table for the terminal: counts per deck against the launch target. */
export function formatBalanceReport(prompts: readonly Prompt[]): string {
  const rows = summarize(prompts).map((summary) => {
    const info = DECKS[summary.deck];
    const target = LAUNCH_TARGETS[summary.deck];
    const main = info.adultOnly ? `${total(summary.base)}/${target.adult}` : `${total(summary.base)}/${target.base}`;
    const adult = info.hasAdultPool ? `${total(summary.adult)}/${target.adult}` : "-";
    const split = `${summary.base.truth}T ${summary.base.dare}D`;
    const settings = Object.values(PROMPT_SETTING)
      .map((setting) => `${setting}:${summary.setting[setting]}`)
      .join(" ");
    return [summary.deck, main, adult, split, settings];
  });
  const header = ["deck", "main", "18+ pool", "main split", "settings"];
  const widths = header.map((title, column) => Math.max(title.length, ...rows.map((row) => (row[column] ?? "").length)));
  const line = (cells: string[]) => cells.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join("  ").trimEnd();
  return [line(header), ...rows.map(line), `total: ${prompts.length} prompts`].join("\n");
}
