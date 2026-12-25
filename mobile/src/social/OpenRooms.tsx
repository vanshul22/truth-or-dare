import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { describeFailure } from "../../../src/features/entry/api";
import { describePlay } from "../../../src/features/entry/openRoomsView";
import { LISTING_REFRESH_MS, type PublicRoomEntry } from "../../../shared/protocol/public-rooms";
import { roomsApi } from "../platform/network";
import { Body, Button, BUTTON } from "../ui/kit";
import { Sheet } from "../ui/Sheet";

const APP_ACTIVE = "active";

/** The rooms whose hosts are looking for players, refreshed while the list is open and the app is on screen. */
export function OpenRooms({ onPick, onClose }: { onPick: (code: string) => void; onClose: () => void }) {
  const [rooms, setRooms] = useState<PublicRoomEntry[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const result = await roomsApi.openRooms();
      if (cancelled) return;
      setProblem(result.ok ? null : describeFailure(result.failure));
      // A failed refresh keeps the last list on screen.
      if (result.ok) setRooms(result.data.rooms);
    }
    void load();
    const timer = setInterval(() => {
      if (AppState.currentState === APP_ACTIVE) void load();
    }, LISTING_REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  return (
    <Sheet title="Open rooms" onClose={onClose}>
      <Body muted>{"Open rooms are for adults (18+) and you will be playing with strangers. The host decides who gets in. Don't share personal details."}</Body>
      {problem ? <Body alert>{problem}</Body> : null}
      {rooms === null && problem === null ? <Body muted>Looking for open rooms…</Body> : null}
      {rooms?.length === 0 ? <Body>Nobody is looking for players at the moment. Start a room and let strangers ask to join.</Body> : null}
      {rooms?.map((room) => (
        <Button key={room.code} label={`${room.host}'s room · ${describePlay(room)} · ${room.players}/${room.maxPlayers}`} kind={BUTTON.SECONDARY} onPress={() => onPick(room.code)} />
      ))}
    </Sheet>
  );
}
