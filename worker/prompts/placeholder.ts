import { DECKS } from "@shared/game/decks";
import { DECK_IDS, PROMPT_AUDIENCE, PROMPT_SETTING } from "@shared/game/enums";
import { PROMPT_TYPES, type Prompt } from "@shared/game/prompts";

/**
 * Stand-in prompts so the whole game can be played before the real library exists (M3).
 * One small set covers every deck, type and difficulty, plus an 18+ pool where a deck has one.
 * Also used as the engine tests' fixture. Replaced by the curated catalogue at M3.
 */
export function placeholderPrompts(perCombination = 3): Prompt[] {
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
            setting: PROMPT_SETTING.ANY,
            audience: info.adultOnly ? PROMPT_AUDIENCE.ADULT : PROMPT_AUDIENCE.ALL,
            minPlayers: 2,
            text: `[placeholder] ${deck} ${type} ${difficulty} #${i}`,
          });
        }
        if (info.hasAdultPool) {
          prompts.push({
            id: `${deck}/${type}/${difficulty}/adult`,
            deck,
            type,
            difficulty,
            setting: PROMPT_SETTING.ANY,
            audience: PROMPT_AUDIENCE.ADULT,
            minPlayers: 2,
            text: `[placeholder] ${deck} ${type} ${difficulty} adult`,
          });
        }
      }
    }
  }
  return prompts;
}
