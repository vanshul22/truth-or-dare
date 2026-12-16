import { isDeckAllowed, type DeckId, type Difficulty } from "./decks";
import { pickOne, type Rng } from "./rng";
import type { RoomMode } from "./settings";

export const PROMPT_TYPES = ["truth", "dare"] as const;
export type PromptType = (typeof PROMPT_TYPES)[number];

/** `in-person` prompts need people in the same room; `remote` ones work over a call. */
export type PromptSetting = "any" | "in-person" | "remote";
/** `adult` prompts are only ever used in 18+ rooms. */
export type PromptAudience = "all" | "adult";

export type Prompt = {
  id: string;
  deck: DeckId;
  type: PromptType;
  difficulty: Difficulty;
  setting: PromptSetting;
  audience: PromptAudience;
  minPlayers: number;
  text: string;
};

export type PromptQuery = {
  deck: DeckId;
  difficulties: readonly Difficulty[];
  type: PromptType;
  isAdult: boolean;
  mode: RoomMode;
  playerCount: number;
  /** Prompts already shown in this game. */
  usedIds: ReadonlySet<string>;
};

export type DrawResult = {
  prompt: Prompt;
  /**
   * Set when every matching prompt had already been used. The caller must then
   * forget these ids (and remember only the new prompt) so the game can go on.
   */
  exhaustedIds: readonly string[];
};

/** Supplies prompts to the engine. The real implementation is backed by the content bundle (M3). */
export interface PromptProvider {
  draw(query: PromptQuery, rng: Rng): DrawResult | null;
}

function settingAllowed(setting: PromptSetting, mode: RoomMode): boolean {
  if (setting === "any") return true;
  if (mode === "local") return setting === "in-person";
  if (mode === "remote") return setting === "remote";
  return false; // mixed rooms have both kinds of players, so only "any" prompts fit everyone
}

/** Every prompt that fits the room, ignoring which ones were already shown. */
export function matchingPrompts(prompts: readonly Prompt[], query: PromptQuery): Prompt[] {
  if (!isDeckAllowed(query.deck, query.isAdult)) return [];
  return prompts.filter(
    (prompt) =>
      prompt.deck === query.deck &&
      prompt.type === query.type &&
      query.difficulties.includes(prompt.difficulty) &&
      (query.isAdult || prompt.audience === "all") &&
      settingAllowed(prompt.setting, query.mode) &&
      prompt.minPlayers <= query.playerCount,
  );
}

export function createPromptProvider(prompts: readonly Prompt[]): PromptProvider {
  return {
    draw(query, rng) {
      const pool = matchingPrompts(prompts, query);
      if (pool.length === 0) return null;
      const unused = pool.filter((prompt) => !query.usedIds.has(prompt.id));
      if (unused.length > 0) return { prompt: pickOne(rng, unused), exhaustedIds: [] };
      return { prompt: pickOne(rng, pool), exhaustedIds: pool.map((prompt) => prompt.id) };
    },
  };
}
