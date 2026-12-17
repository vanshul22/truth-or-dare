import { createPromptProvider } from "@shared/game/prompts";
import { placeholderPrompts } from "./placeholder";

/** The prompts the room Durable Object draws from. M3 replaces the placeholders with the curated library. */
export const PROMPT_CATALOG = createPromptProvider(placeholderPrompts());
