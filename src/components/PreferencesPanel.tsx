"use client";

import { useId } from "react";
import { ICON } from "@/icons/icons";
import { canVibrate } from "@/features/party/usePartyMoments";
import { useIsClient } from "@/hooks/useIsClient";
import { usePrefs } from "@/prefs/usePrefs";
import { VOLUME_MAX, VOLUME_MIN } from "@/prefs/schema";
import { PROMPT_LANGUAGE, type PromptLanguage } from "../../shared/game/enums";
import { APPEARANCE, HTML_ATTRIBUTE, MOTION, TEXT_SIZE, THEMES, type Appearance, type Motion, type TextSize, type Theme } from "@/theme/constants";
import { THEME_DEFINITIONS } from "@/theme/themes";
import { Button, BUTTON_VARIANT } from "./ui/Button";
import { Segmented, Slider, Toggle } from "./ui/Controls";
import { Icon } from "./ui/Icon";

const APPEARANCE_OPTIONS = [
  { value: APPEARANCE.LIGHT, label: "Light", icon: <Icon icon={ICON.LIGHT} /> },
  { value: APPEARANCE.DARK, label: "Dark", icon: <Icon icon={ICON.DARK} /> },
  { value: APPEARANCE.SYSTEM, label: "Auto", icon: <Icon icon={ICON.SYSTEM} /> },
] as const;

const MOTION_OPTIONS = [
  { value: MOTION.FULL, label: "Full" },
  { value: MOTION.REDUCED, label: "Reduced" },
  { value: MOTION.OFF, label: "Off" },
] as const;

const TEXT_OPTIONS = [
  { value: TEXT_SIZE.NORMAL, label: "Normal" },
  { value: TEXT_SIZE.LARGE, label: "Large" },
] as const;

const LANGUAGE_OPTIONS = [
  { value: PROMPT_LANGUAGE.ENGLISH, label: "English" },
  { value: PROMPT_LANGUAGE.HINGLISH, label: "Hinglish" },
] as const;

function ThemeChoice({ theme, selected, onSelect, groupName }: { theme: Theme; selected: boolean; onSelect: () => void; groupName: string }) {
  const definition = THEME_DEFINITIONS[theme];
  return (
    <label className="block w-[calc((100%-0.75rem)/2)] cursor-pointer sm:w-[calc((100%-1.5rem)/3)] has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-primary [border-radius:var(--r-card)]">
      <input type="radio" name={groupName} checked={selected} onChange={onSelect} className="sr-only" />
      <span
        {...{ [HTML_ATTRIBUTE.THEME]: theme }}
        className={`theme-scope card block p-3 transition-transform motion-lift ${selected ? "ring-3 ring-offset-2 ring-offset-background" : "hover:-translate-y-0.5"}`}
        style={selected ? ({ "--tw-ring-color": "var(--primary)" } as React.CSSProperties) : undefined}
      >
        <span className="font-display block text-lg font-bold">{definition.label}</span>
        <span className="block text-xs text-muted">{definition.feel}</span>
        <span className="mt-3 flex items-center gap-1.5" aria-hidden="true">
          <span className="size-5 rounded-full bg-primary" />
          <span className="size-5 rounded-full bg-truth" />
          <span className="size-5 rounded-full bg-dare" />
          <span className="ml-auto text-xs font-bold text-primary">{selected ? "Selected" : ""}</span>
        </span>
      </span>
    </label>
  );
}

/** Personal preferences: look, motion, sound and the last game setup. Everything here stays on this device. */
export function PreferencesPanel() {
  const { prefs, setPrefs, resetPrefs } = usePrefs();
  const themeGroup = useId();
  const client = useIsClient();
  return (
    <div className="grid gap-8">
      <fieldset>
        <legend className="mb-3 flex items-center gap-2 font-display text-xl font-bold">
          <Icon icon={ICON.THEME} size={24} />
          Theme
        </legend>
        {/* Wraps and centres, so a last row that is not full sits in the middle. */}
        <div className="flex flex-wrap justify-center gap-3">
          {THEMES.map((theme) => (
            <ThemeChoice key={theme} theme={theme} groupName={themeGroup} selected={prefs.theme === theme} onSelect={() => setPrefs({ theme })} />
          ))}
        </div>
      </fieldset>

      <Segmented<Appearance> label="Appearance" value={prefs.appearance} options={APPEARANCE_OPTIONS} onChange={(appearance) => setPrefs({ appearance })} />
      <Segmented<Motion> label="Motion" value={prefs.motion} options={MOTION_OPTIONS} onChange={(motion) => setPrefs({ motion })} />
      <Segmented<PromptLanguage> label="Prompt language" value={prefs.language} options={LANGUAGE_OPTIONS} onChange={(language) => setPrefs({ language })} />
      <Segmented<TextSize> label="Text size" value={prefs.textSize} options={TEXT_OPTIONS} onChange={(textSize) => setPrefs({ textSize })} />

      <div className="grid gap-1">
        <Toggle label="Sound" description="A short party tune when a game ends" checked={prefs.sound} onChange={(sound) => setPrefs({ sound })} icon={<Icon icon={prefs.sound ? ICON.SOUND_ON : ICON.SOUND_OFF} />} />
        <Slider label="Volume" value={prefs.volume} min={VOLUME_MIN} max={VOLUME_MAX} disabled={!prefs.sound} onChange={(volume) => setPrefs({ volume })} />
        <Toggle label="Vibration" description={client && !canVibrate() ? "This browser can't vibrate. No iPhone browser allows websites to." : "When you are picked and when a game ends. Silent mode or battery saver can block it."} checked={prefs.haptics} onChange={(haptics) => setPrefs({ haptics })} icon={<Icon icon={ICON.HAPTICS} />} />
        <Toggle label="Open chat on new message" description="Off: you only see a short preview and a count" checked={prefs.chatPopup} onChange={(chatPopup) => setPrefs({ chatPopup })} icon={<Icon icon={ICON.CHAT} />} />
        <Toggle label="Remember my last game setup" description="Pre-fills the next room you create" checked={prefs.rememberSetup} onChange={(rememberSetup) => setPrefs({ rememberSetup })} />
      </div>

      <div>
        <Button variant={BUTTON_VARIANT.SECONDARY} onClick={resetPrefs}>
          Reset to defaults
        </Button>
      </div>
    </div>
  );
}
