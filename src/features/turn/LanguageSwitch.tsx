"use client";

import { usePrefs } from "@/prefs/usePrefs";
import { PROMPT_LANGUAGE, type PromptLanguage } from "../../../shared/game/enums";

const OPTIONS: readonly { value: PromptLanguage; label: string; hint: string }[] = [
  { value: PROMPT_LANGUAGE.ENGLISH, label: "English", hint: "Show prompts in English" },
  { value: PROMPT_LANGUAGE.HINGLISH, label: "Hinglish", hint: "Show prompts in Hinglish (Hindi in English letters)" },
];

/**
 * Picks the language this device reads prompts in. It is a personal preference, saved on this device,
 * so one player can read Hinglish while another reads English in the same game.
 */
export function LanguageSwitch() {
  const { prefs, setPrefs } = usePrefs();
  return (
    <div role="group" aria-label="Prompt language" className="inline-flex gap-1 rounded-full border border-border bg-surface p-0.5">
      {OPTIONS.map((option) => {
        const selected = prefs.language === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            aria-label={option.hint}
            onClick={() => setPrefs({ language: option.value })}
            className={`btn motion-lift min-h-9 min-w-11 rounded-full px-3 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary ${selected ? "bg-primary text-on-primary" : "text-muted hover:text-foreground"}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
