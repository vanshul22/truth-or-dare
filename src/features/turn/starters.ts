import { PROMPT_LANGUAGE, PROMPT_TYPE, type PromptLanguage, type PromptType } from "../../../shared/game/enums";

/** Openings a player can tap and finish, so nobody starts from an empty box. */
export const STARTERS: Readonly<Record<PromptLanguage, Readonly<Record<PromptType, readonly string[]>>>> = {
  [PROMPT_LANGUAGE.ENGLISH]: {
    [PROMPT_TYPE.TRUTH]: ["Who in this room would you ", "What is the last lie you told ", "Tell us about the time you "],
    [PROMPT_TYPE.DARE]: ["Do your best impression of ", "Sing a line from ", "Send a voice note saying "],
  },
  [PROMPT_LANGUAGE.HINGLISH]: {
    [PROMPT_TYPE.TRUTH]: ["Is room mein tum kisko ", "Tumne last jhooth kisse bola ", "Woh time batao jab tum "],
    [PROMPT_TYPE.DARE]: ["Acting karke dikhao ", "Ek line gaake sunao ", "Voice note bhejo jisme bolo "],
  },
};
