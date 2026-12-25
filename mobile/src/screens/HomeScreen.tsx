import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { serverIsUp } from "../server";
import { INK, usePalette } from "../theme";

const LINK = { CHECKING: "checking", UP: "up", DOWN: "down" } as const;
type Link = (typeof LINK)[keyof typeof LINK];

const MESSAGE: Readonly<Record<Link, string>> = {
  [LINK.CHECKING]: "Connecting to the game server…",
  [LINK.UP]: "Connected to the game server.",
  [LINK.DOWN]: "Can't reach the game server. Check your internet.",
};

export function HomeScreen() {
  const palette = usePalette();
  const [link, setLink] = useState<Link>(LINK.CHECKING);

  const check = useCallback(async () => {
    setLink(LINK.CHECKING);
    setLink((await serverIsUp()) ? LINK.UP : LINK.DOWN);
  }, []);

  useEffect(() => {
    void serverIsUp().then((up) => setLink(up ? LINK.UP : LINK.DOWN));
  }, []);

  return (
    <View style={[styles.screen, { backgroundColor: palette.bg }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
        Truth or Dare
      </Text>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: link === LINK.DOWN ? palette.dare : palette.border }]}>
        <Text accessibilityLiveRegion="polite" style={[styles.message, { color: palette.text }]}>
          {MESSAGE[link]}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={link === LINK.CHECKING}
        onPress={() => void check()}
        style={({ pressed }) => [styles.button, { backgroundColor: palette.primary, opacity: pressed || link === LINK.CHECKING ? 0.6 : 1 }]}
      >
        <Text style={styles.buttonText}>Check again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  title: { fontSize: 32, fontWeight: "800", textAlign: "center" },
  card: { alignSelf: "stretch", borderWidth: 2, borderRadius: 16, padding: 16 },
  message: { fontSize: 16, textAlign: "center" },
  button: { minHeight: 48, justifyContent: "center", borderRadius: 12, paddingHorizontal: 24 },
  buttonText: { color: INK.LIGHT, fontSize: 16, fontWeight: "700" },
});
