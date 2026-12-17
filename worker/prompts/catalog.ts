import { loadLibrary } from "@shared/content/library";
import { createPromptProvider } from "@shared/game/prompts";

/** The curated prompt library (`content/decks`), validated at CI time by `pnpm content:launch` and bundled into the Worker. */
export const PROMPT_CATALOG = createPromptProvider(loadLibrary());
