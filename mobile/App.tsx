import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import { ScrollView } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import type { Visit } from "./src/entry";
import { HomeScreen } from "./src/screens/HomeScreen";
import { RoomScreen } from "./src/screens/RoomScreen";
import { usePalette } from "./src/theme";

export default function App() {
  const palette = usePalette();
  const [visit, setVisit] = useState<Visit | null>(null);
  const goHome = useCallback(() => setVisit(null), []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
          {visit ? <RoomScreen key={visit.code} visit={visit} onHome={goHome} /> : <HomeScreen onEnter={setVisit} />}
        </ScrollView>
      </SafeAreaView>
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}
