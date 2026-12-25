import { useEffect, useEffectEvent, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { bySeat, initialOf, playerHue } from "../../../src/features/room/viewModel";
import { SPIN_STATE, type SpinState } from "../../../src/features/spinner/constants";
import { normalizeAngle, spinAngle, spinState } from "../../../src/features/spinner/spinMath";
import { MOTION } from "../../../src/theme/constants";
import { seatAngle } from "../../../shared/game/spin";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { INK, usePalette } from "../theme";

const SIZE = 280;
const SEAT = 44;
const RADIUS = SIZE / 2 - SEAT / 2;

type Props = { room: RoomSnapshot; clockOffsetMs: number | null; onPicked: (playerId: string) => void };

/** The bottle and the seats around it. The server decides where it stops; this only draws the turning. */
export function Spinner({ room, clockOffsetMs, onPicked }: Props) {
  const palette = usePalette();
  const turn = room.turn;
  const spin = turn?.spin ?? null;
  const [view, setView] = useState<{ angle: number; state: SpinState; startAt: number | null }>({ angle: 0, state: SPIN_STATE.IDLE, startAt: null });
  const rest = useRef(0);
  const startAt = spin?.startAt ?? null;
  const revealAt = spin?.revealAt ?? null;
  const finalAngle = spin?.finalAngle ?? null;

  // Every frame is worked out from the time alone, so a phone that wakes mid-spin shows what everyone else sees.
  useEffect(() => {
    if (startAt === null || revealAt === null || finalAngle === null) return undefined;
    const plan = { startAt, revealAt, finalAngle };
    const from = rest.current;
    let frame = 0;
    const tick = () => {
      const serverNow = Date.now() + (clockOffsetMs ?? 0);
      const state = spinState(plan, serverNow);
      setView({ angle: spinAngle({ plan, serverNow, restAngle: from, motion: MOTION.FULL }), state, startAt });
      if (state === SPIN_STATE.SETTLED) rest.current = normalizeAngle(finalAngle);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [startAt, revealAt, finalAngle, clockOffsetMs]);

  const seated = bySeat(room.players);
  const order = spin ? spin.seatIds.flatMap((id) => seated.find((player) => player.id === id) ?? []) : seated;
  // Only the spin that was actually drawn counts; before its first frame the view still holds the last one.
  const settled = spin !== null && view.startAt === spin.startAt && view.state === SPIN_STATE.SETTLED;
  const picked = settled ? (seated.find((player) => player.id === turn?.targetId) ?? null) : null;

  const announce = useEffectEvent(onPicked);
  const pickedId = picked?.id ?? null;
  const pickedKey = picked ? `${turn?.id}:${picked.id}` : null;
  useEffect(() => {
    if (pickedKey !== null && pickedId !== null) announce(pickedId);
  }, [pickedKey, pickedId]);

  return (
    <View style={styles.stage}>
      <View style={{ width: SIZE, height: SIZE }}>
        {order.map((player, index) => {
          const angle = (seatAngle(index, order.length) * Math.PI) / 180;
          const chosen = picked?.id === player.id;
          return (
            <View
              key={player.id}
              accessibilityLabel={player.nickname}
              style={[styles.seat, { left: SIZE / 2 - SEAT / 2 + RADIUS * Math.sin(angle), top: SIZE / 2 - SEAT / 2 - RADIUS * Math.cos(angle), backgroundColor: `hsl(${playerHue(player.color)}, 70%, 45%)`, borderColor: chosen ? palette.text : "transparent", opacity: player.online ? 1 : 0.4 }]}
            >
              <Text style={styles.initial}>{initialOf(player.nickname)}</Text>
            </View>
          );
        })}
        <View style={[styles.bottle, { transform: [{ rotate: `${view.angle}deg` }] }]}>
          <View style={[styles.cap, { backgroundColor: palette.truth }]} />
          <View style={[styles.neck, { backgroundColor: palette.primary }]} />
          <View style={[styles.body, { backgroundColor: palette.primary }]}>
            <View style={styles.label} />
          </View>
        </View>
      </View>
      <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: palette.text }]}>
        {picked ? `${picked.nickname} was picked.` : spin ? "Spinning…" : " "}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: "center", gap: 8 },
  seat: { position: "absolute", width: SEAT, height: SEAT, borderRadius: SEAT / 2, borderWidth: 3, alignItems: "center", justifyContent: "center" },
  initial: { color: INK.LIGHT, fontSize: 18, fontWeight: "800" },
  // Centred on the circle, so it turns about its own middle.
  bottle: { position: "absolute", left: SIZE / 2 - 28, top: SIZE / 2 - 80, width: 56, height: 160, alignItems: "center" },
  cap: { width: 18, height: 12, borderRadius: 3 },
  neck: { width: 20, height: 48 },
  body: { width: 56, height: 100, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, justifyContent: "center" },
  label: { height: 34, backgroundColor: INK.LIGHT, opacity: 0.85 },
  caption: { fontSize: 16, fontWeight: "700" },
});
