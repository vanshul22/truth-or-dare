"use client";

import { usePrefs } from "@/prefs/usePrefs";
import { PROMPT_LANGUAGE, type PromptLanguage } from "../../../shared/game/enums";

// Each spoken name begins with the letters on the button, so a voice command can say what is on screen.
const OPTIONS: readonly { value: PromptLanguage; label: string; hint: string; shape: string }[] = [
  { value: PROMPT_LANGUAGE.ENGLISH, label: "EN", hint: "EN, English", shape: "rounded-l-full" },
  { value: PROMPT_LANGUAGE.HINGLISH, label: "HI", hint: "HI, Hinglish (Hindi in Roman letters)", shape: "rounded-r-full" },
];

/**
 * Picks the language this device reads prompts in. It is a personal preference, saved on this device,
 * so one player can read Hinglish while another reads English in the same game.
 *
 * Each button is a 44 px tap target, but the two-part pill drawn across them is small and the group's
 * negative margin gives the extra height back to the card's padding, so the switch costs little room.
 * These are not `.btn`: themes pad and outline that class, which would split the pill into two pieces.
 */
export function LanguageSwitch() {
  const { prefs, setPrefs } = usePrefs();
  return (
    <div role="group" aria-label="Prompt language" className="-my-2 inline-flex shrink-0 items-center">
      {OPTIONS.map((option) => {
        const selected = prefs.language === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            aria-label={option.hint}
            onClick={() => setPrefs({ language: option.value })}
            className="group flex min-h-11 min-w-11 items-center justify-center focus-visible:outline-3 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
          >
            <span className={`w-full border py-0.5 text-center text-xs font-bold ${option.shape} ${selected ? "border-primary bg-primary text-on-primary" : "border-border bg-surface text-muted group-hover:text-foreground"}`}>
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
