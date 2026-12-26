import { useState } from "react";
import { View } from "react-native";
import { START_TUNE } from "../../src/features/party/tunes";
import { APPEARANCE, MOTION, THEMES } from "../../src/theme/constants";
import { THEME_DEFINITIONS } from "../../src/theme/themes";
import { PROMPT_LANGUAGE } from "../../shared/game/enums";
import { playTune } from "./feel";
import { usePrefs } from "./prefs";
import { Body, Button, BUTTON, styles } from "./ui/kit";
import { Sheet } from "./ui/Sheet";

const APPEARANCES = [
  [APPEARANCE.SYSTEM, "Same as phone"],
  [APPEARANCE.LIGHT, "Light"],
  [APPEARANCE.DARK, "Dark"],
] as const;
const VOLUMES = [
  [30, "Low"],
  [70, "Medium"],
  [100, "High"],
] as const;
const MOTIONS = [
  [MOTION.FULL, "Full"],
  [MOTION.REDUCED, "Less"],
  [MOTION.OFF, "Off"],
] as const;
const LANGUAGES = [
  [PROMPT_LANGUAGE.ENGLISH, "English"],
  [PROMPT_LANGUAGE.HINGLISH, "Hinglish"],
] as const;

function Choice<T extends string | number>({ label, options, value, onPick }: { label: string; options: readonly (readonly [T, string])[]; value: T; onPick: (value: T) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Body muted>{label}</Body>
      <View style={styles.row}>
        {options.map(([option, name]) => (
          <Button key={option} label={name} selected={option === value} onPress={() => onPick(option)} />
        ))}
      </View>
    </View>
  );
}

function Switch({ label, on, onToggle }: { label: string; on: boolean; onToggle: (on: boolean) => void }) {
  return <Button label={`${label}: ${on ? "on" : "off"}`} selected={on} onPress={() => onToggle(!on)} />;
}

/** This phone's own look, sound and feel. Nothing here changes the game for anyone else. */
export function SettingsButton() {
  const [open, setOpen] = useState(false);
  const { prefs, set } = usePrefs();
  return (
    <View style={{ alignItems: "flex-end" }}>
      <Button label="Settings" kind={BUTTON.SECONDARY} onPress={() => setOpen(true)} />
      {open ? (
        <Sheet title="Settings" onClose={() => setOpen(false)}>
          <Choice label="Theme" options={THEMES.map((theme) => [theme, THEME_DEFINITIONS[theme].label] as const)} value={prefs.theme} onPick={(theme) => set({ theme })} />
          <Choice label="Light or dark" options={APPEARANCES} value={prefs.appearance} onPick={(appearance) => set({ appearance })} />
          <Switch label="Sound" on={prefs.sound} onToggle={(sound) => set({ sound })} />
          {prefs.sound ? (
            <Choice label="Volume" options={VOLUMES} value={prefs.volume} onPick={(volume) => { set({ volume }); void playTune("start", START_TUNE); }} />
          ) : null}
          <Switch label="Vibration" on={prefs.haptics} onToggle={(haptics) => set({ haptics })} />
          <Choice label="Movement" options={MOTIONS} value={prefs.motion} onPick={(motion) => set({ motion })} />
          <Switch label="Open chat on new messages" on={prefs.chatPopup} onToggle={(chatPopup) => set({ chatPopup })} />
          <Choice label="Question language" options={LANGUAGES} value={prefs.language} onPick={(language) => set({ language })} />
        </Sheet>
      ) : null}
    </View>
  );
}
