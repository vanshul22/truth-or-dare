import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { usePalette } from "../theme";

export const BUTTON = { PRIMARY: "primary", SECONDARY: "secondary" } as const;
type ButtonKind = (typeof BUTTON)[keyof typeof BUTTON];

export function Title({ children }: { children: ReactNode }) {
  const palette = usePalette();
  return (
    <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
      {children}
    </Text>
  );
}

export function Body({ children, muted = false, alert = false }: { children: ReactNode; muted?: boolean; alert?: boolean }) {
  const palette = usePalette();
  return (
    <Text accessibilityLiveRegion={alert ? "polite" : "none"} style={[styles.body, { color: alert ? palette.dare : muted ? palette.muted : palette.text }]}>
      {children}
    </Text>
  );
}

export function Card({ children }: { children: ReactNode }) {
  const palette = usePalette();
  return <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderRadius: palette.cardRadius }]}>{children}</View>;
}

export function Button({ label, onPress, kind = BUTTON.PRIMARY, disabled = false, selected }: { label: string; onPress: () => void; kind?: ButtonKind; disabled?: boolean; selected?: boolean }) {
  const palette = usePalette();
  const filled = selected ?? kind === BUTTON.PRIMARY;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: filled ? palette.primary : palette.surface, borderColor: filled ? palette.primary : palette.border, borderRadius: palette.controlRadius, opacity: pressed || disabled ? 0.6 : 1 }]}
    >
      <Text style={[styles.buttonText, { color: filled ? palette.onPrimary : palette.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, ...input }: TextInputProps & { label: string }) {
  const palette = usePalette();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: palette.muted }]}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={palette.muted} {...input} style={[styles.input, { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text }]} />
    </View>
  );
}

export const styles = StyleSheet.create({
  title: { fontSize: 30, fontWeight: "800", textAlign: "center" },
  body: { fontSize: 16, lineHeight: 22 },
  card: { borderWidth: 2, borderRadius: 16, padding: 16, gap: 12 },
  button: { minHeight: 48, justifyContent: "center", alignItems: "center", borderRadius: 12, borderWidth: 2, paddingHorizontal: 16, paddingVertical: 8 },
  buttonText: { fontSize: 16, fontWeight: "700", textAlign: "center" },
  field: { gap: 4 },
  label: { fontSize: 14, fontWeight: "600" },
  input: { minHeight: 48, borderWidth: 2, borderRadius: 12, paddingHorizontal: 12, fontSize: 16 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
