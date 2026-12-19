import { ANSWER_MODE } from "@shared/game/answers";
import { DECKS } from "@shared/game/decks";
import { DECK_IDS, PROMPT_AUDIENCE, PROMPT_SETTING, PROMPT_TYPE } from "@shared/game/enums";
import { PROMPT_TYPES, type Prompt } from "@shared/game/prompts";

/**
 * Synthetic prompts covering every deck, type and difficulty (plus an 18+ pool where a deck has one).
 * Used as the engine tests' fixture, so those tests do not depend on the curated library's wording.
 */
export function placeholderPrompts(perCombination = 3): Prompt[] {
  const prompts: Prompt[] = [];
  for (const deck of DECK_IDS) {
    const info = DECKS[deck];
    for (const difficulty of info.difficulties) {
      for (const type of PROMPT_TYPES) {
        const answer = type === PROMPT_TYPE.TRUTH ? { mode: ANSWER_MODE.TEXT } : null;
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
            hinglish: `[placeholder hinglish] ${deck} ${type} ${difficulty} #${i}`,
            answer,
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
            hinglish: `[placeholder hinglish] ${deck} ${type} ${difficulty} adult`,
            answer,
          });
        }
      }
    }
  }
  return prompts;
}
