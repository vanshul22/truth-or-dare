import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Text, View } from "react-native";
import type { ReactionEntry } from "../../../src/realtime/roomClient";
import type { PublicPlayer } from "../../../shared/protocol/snapshot";
import { MOTION } from "../../../src/theme/constants";
import { prefsStore } from "../prefs";
import { usePalette } from "../theme";

const FLIGHT_MS = 2600;
const HEIGHT = 340;
/** The same spread as the website, so a reaction rises from the same place on every screen. */
const spot = (seq: number) => 8 + ((seq * 37) % 78);

function Rising({ reaction, name }: { reaction: ReactionEntry; name: string }) {
  const palette = usePalette();
  const [progress] = useState(() => new Animated.Value(0));
  const [gone, setGone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((system) => {
      if (cancelled) return;
      const still = system || prefsStore.getState().motion !== MOTION.FULL;
      // With reduced motion it stays put and only the fade happens.
      if (still) progress.setValue(0.5);
      Animated.timing(progress, { toValue: 1, duration: FLIGHT_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => setGone(true));
    });
    return () => {
      cancelled = true;
      progress.stopAnimation();
    };
  }, [progress]);

  if (gone) return null;
  return (
    <Animated.View style={{ position: "absolute", left: `${spot(reaction.seq)}%`, bottom: 0, alignItems: "center", opacity: progress.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -HEIGHT + 60] }) }] }}>
      <Text style={{ fontSize: 36 }}>{reaction.emoji}</Text>
      <Text style={{ fontSize: 12, fontWeight: "700", color: palette.text, backgroundColor: palette.surface, borderRadius: 8, paddingHorizontal: 6 }}>{name}</Text>
    </Animated.View>
  );
}

/** Emoji rising over the top of the screen. Only those that arrive while it is shown, so nothing is replayed. */
export function ReactionLayer({ reactions, players }: { reactions: readonly ReactionEntry[]; players: readonly PublicPlayer[] }) {
  const [baseline] = useState(() => reactions[reactions.length - 1]?.seq ?? 0);
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: HEIGHT, zIndex: 10 }}>
      {reactions
        .filter((reaction) => reaction.seq > baseline)
        .map((reaction) => (
          <Rising key={reaction.seq} reaction={reaction} name={players.find((player) => player.id === reaction.from)?.nickname ?? "Someone"} />
        ))}
    </View>
  );
}
