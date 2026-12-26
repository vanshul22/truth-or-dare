import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Linking, ScrollView } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { roomCodeFromLink } from "../src/features/entry/join";
import { MODE } from "../src/theme/constants";
import type { Visit } from "./src/entry";
import { HomeScreen } from "./src/screens/HomeScreen";
import { RoomScreen } from "./src/screens/RoomScreen";
import { SettingsButton } from "./src/Settings";
import { useMode, usePalette } from "./src/theme";

export default function App() {
  const palette = usePalette();
  const [visit, setVisit] = useState<Visit | null>(null);
  const goHome = useCallback(() => setVisit(null), []);
  const mode = useMode();
  /** The room named by an invite link that opened the app. `at` makes a second tap on the same link count. */
  const [invite, setInvite] = useState<{ code: string; at: number } | null>(null);

  useEffect(() => {
    function follow(link: string | null | undefined) {
      const code = link ? roomCodeFromLink(link) : null;
      if (code === null) return;
      setInvite({ code, at: Date.now() });
      setVisit(null);
    }
    void Linking.getInitialURL().then(follow);
    const watch = Linking.addEventListener("url", (event) => follow(event.url));
    return () => watch.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
          <SettingsButton />
          {visit ? <RoomScreen key={visit.code} visit={visit} onHome={goHome} /> : <HomeScreen key={invite?.at ?? 0} invited={invite?.code} onEnter={setVisit} />}
        </ScrollView>
      </SafeAreaView>
      <StatusBar style={mode === MODE.DARK ? MODE.LIGHT : MODE.DARK} />
    </SafeAreaProvider>
  );
}
