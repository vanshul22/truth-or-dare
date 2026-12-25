import { useState } from "react";
import { View } from "react-native";
import { describeFailure } from "../../../src/features/entry/api";
import { roomAvailability } from "../../../src/features/entry/join";
import { loadLastSession, saveSession } from "../../../src/features/entry/session";
import { readJson, writeJson } from "../../../src/features/entry/storage";
import { nicknameProblem } from "../../../src/features/entry/wizard";
import { ENTRY_KIND } from "../../../src/realtime/roomClient";
import { NICKNAME_MAX_LENGTH } from "../../../shared/game/constants";
import { DECKS } from "../../../shared/game/decks";
import { DECK_ID, ROOM_MODE, type DeckId } from "../../../shared/game/enums";
import { isValidRoomCode, normalizeRoomCode } from "../../../shared/game/room-code";
import { resume, type Visit } from "../entry";
import { deviceId, roomsApi } from "../platform/network";
import { storage } from "../platform/storage";
import { Body, Button, BUTTON, Card, Field, styles, Title } from "../ui/kit";

const NICKNAME_KEY = "tod:app:nickname";
/** 18+ decks are not in the app: whether the app stores allow them is still open. */
const APP_DECKS = Object.values(DECKS).filter((deck) => !deck.adultOnly);

export function HomeScreen({ onEnter }: { onEnter: (visit: Visit) => void }) {
  const [nickname, setNickname] = useState(() => {
    const saved = readJson(storage, NICKNAME_KEY);
    return typeof saved === "string" ? saved : "";
  });
  const [deck, setDeck] = useState<DeckId>(DECK_ID.FRIENDS_NORMAL);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = loadLastSession(storage);

  /** Checks the nickname and remembers it; null when it cannot be used. */
  function takeNickname(): string | null {
    const wrong = nicknameProblem(nickname);
    setProblem(wrong);
    if (wrong) return null;
    writeJson(storage, NICKNAME_KEY, nickname.trim());
    return nickname.trim();
  }

  async function create(bot: boolean) {
    const name = takeNickname();
    if (name === null) return;
    setBusy(true);
    const result = await roomsApi.createRoom({ mode: ROOM_MODE.REMOTE, isAdult: false, nickname: name, deviceId: deviceId(), ageAttested: false, settings: { deck }, ...(bot ? { bot: true } : {}) });
    setBusy(false);
    if (!result.ok) return setProblem(describeFailure(result.failure));
    const { playerId, token, epoch } = result.data;
    saveSession(storage, { code: result.data.code, playerId, token, epoch, isHost: true });
    const visit = resume(result.data.code);
    if (visit) onEnter(visit);
  }

  async function join() {
    const wanted = normalizeRoomCode(code);
    if (!isValidRoomCode(wanted)) return setProblem("Room codes have 6 letters and numbers.");
    const held = resume(wanted);
    if (held) return onEnter(held);
    const name = takeNickname();
    if (name === null) return;
    setBusy(true);
    const result = await roomsApi.roomInfo(wanted);
    setBusy(false);
    if (!result.ok) return setProblem(describeFailure(result.failure));
    if (result.data.adultsOnly || result.data.needsApproval) return setProblem("18+ and open rooms are not in the app yet. Join this one from the website.");
    const availability = roomAvailability(result.data);
    if (!availability.canJoin) return setProblem(availability.reason);
    onEnter({ code: wanted, session: null, entry: { kind: ENTRY_KIND.JOIN, nickname: name, ageAttested: false } });
  }

  return (
    <>
      <Title>Truth or Dare</Title>
      {last ? <Button label={`Back to room ${last.code}`} kind={BUTTON.SECONDARY} onPress={() => { const visit = resume(last.code); if (visit) onEnter(visit); }} /> : null}
      <Field label="Your nickname" value={nickname} onChangeText={(value) => { setNickname(value); setProblem(null); }} maxLength={NICKNAME_MAX_LENGTH} autoCorrect={false} />
      {problem ? <Body alert>{problem}</Body> : null}
      <Card>
        <Body>Join friends</Body>
        <Field label="Room code" value={code} onChangeText={(value) => { setCode(value); setProblem(null); }} autoCapitalize="characters" autoCorrect={false} onSubmitEditing={() => void join()} />
        <Button label="Join" disabled={busy} onPress={() => void join()} />
      </Card>
      <Card>
        <Body>Start a room</Body>
        <View style={styles.row}>
          {APP_DECKS.map((entry) => (
            <Button key={entry.id} label={entry.label} selected={entry.id === deck} onPress={() => setDeck(entry.id)} />
          ))}
        </View>
        <Button label="Create room" disabled={busy} onPress={() => void create(false)} />
        <Button label="Play with a bot" kind={BUTTON.SECONDARY} disabled={busy} onPress={() => void create(true)} />
      </Card>
    </>
  );
}
