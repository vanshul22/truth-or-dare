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
import { OpenRooms } from "../social/OpenRooms";
import { Body, Button, BUTTON, Card, Field, styles, Title } from "../ui/kit";

const NICKNAME_KEY = "tod:app:nickname";
/** 18+ decks are not in the app: whether the app stores allow them is still open. */
const APP_DECKS = Object.values(DECKS).filter((deck) => !deck.adultOnly);

export function HomeScreen({ invited = "", onEnter }: { invited?: string; onEnter: (visit: Visit) => void }) {
  const [nickname, setNickname] = useState(() => {
    const saved = readJson(storage, NICKNAME_KEY);
    return typeof saved === "string" ? saved : "";
  });
  const [deck, setDeck] = useState<DeckId>(DECK_ID.FRIENDS_NORMAL);
  const [code, setCode] = useState(invited);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = loadLastSession(storage);
  const [browsing, setBrowsing] = useState(false);
  const [anyone, setAnyone] = useState(false);
  const [approve, setApprove] = useState(true);
  /** Ticked by the person: they are 18 or older. Needed to open a room to strangers, or to join one. */
  const [adult, setAdult] = useState(false);
  const [adultRoom, setAdultRoom] = useState<string | null>(null);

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
    const isPublic = anyone && !bot;
    if (isPublic && !adult) return setProblem("Please confirm you are 18 or older to open a room to strangers.");
    setBusy(true);
    const result = await roomsApi.createRoom({ mode: ROOM_MODE.REMOTE, isAdult: false, nickname: name, deviceId: deviceId(), ageAttested: isPublic, settings: { deck, ...(isPublic ? { joinApproval: approve } : {}) }, ...(isPublic ? { isPublic } : {}), ...(bot ? { bot: true } : {}) });
    setBusy(false);
    if (!result.ok) return setProblem(describeFailure(result.failure));
    const { playerId, token, epoch } = result.data;
    saveSession(storage, { code: result.data.code, playerId, token, epoch, isHost: true });
    const visit = resume(result.data.code);
    if (visit) onEnter(visit);
  }

  async function join(picked?: string) {
    const wanted = normalizeRoomCode(picked ?? code);
    if (!isValidRoomCode(wanted)) return setProblem("Room codes have 6 letters and numbers.");
    const held = resume(wanted);
    if (held) return onEnter(held);
    const name = takeNickname();
    if (name === null) return;
    setBusy(true);
    const result = await roomsApi.roomInfo(wanted);
    setBusy(false);
    if (!result.ok) return setProblem(describeFailure(result.failure));
    if (result.data.isAdult) return setProblem("18+ rooms are not in the app. Join this one from the website.");
    const availability = roomAvailability(result.data);
    if (!availability.canJoin) return setProblem(availability.reason);
    if (result.data.adultsOnly && !adult) return setAdultRoom(wanted);
    onEnter({ code: wanted, session: null, entry: { kind: ENTRY_KIND.JOIN, nickname: name, ageAttested: result.data.adultsOnly } });
  }

  return (
    <>
      <Title>Truth or Dare</Title>
      {last ? <Button label={`Back to room ${last.code}`} kind={BUTTON.SECONDARY} onPress={() => { const visit = resume(last.code); if (visit) onEnter(visit); }} /> : null}
      <Field label="Your nickname" value={nickname} onChangeText={(value) => { setNickname(value); setProblem(null); }} maxLength={NICKNAME_MAX_LENGTH} autoCorrect={false} />
      {problem ? <Body alert>{problem}</Body> : null}
      {adultRoom ? (
        <Card>
          <Body>Room {adultRoom} is open to strangers, so everyone in it has to confirm they are 18 or older.</Body>
          <Body muted>{"This is a self-declaration. We don't verify anyone's age."}</Body>
          <Button label={adult ? "✓ I am 18 or older" : "I confirm that I am 18 or older"} selected={adult} onPress={() => setAdult(!adult)} />
          <Button label={`Ask to join ${adultRoom}`} disabled={busy || !adult} onPress={() => void join(adultRoom)} />
        </Card>
      ) : null}
      <Card>
        <Body>{invited ? "You were invited. Add your nickname and tap Join." : "Join friends"}</Body>
        <Field label="Room code" value={code} onChangeText={(value) => { setCode(value); setProblem(null); }} autoCapitalize="characters" autoCorrect={false} onSubmitEditing={() => void join()} />
        <Button label="Join" disabled={busy} onPress={() => void join()} />
        <Button label="Find players" kind={BUTTON.SECONDARY} onPress={() => setBrowsing(true)} />
      </Card>
      <Card>
        <Body>Start a room</Body>
        <View style={styles.row}>
          {APP_DECKS.map((entry) => (
            <Button key={entry.id} label={entry.label} selected={entry.id === deck} onPress={() => setDeck(entry.id)} />
          ))}
        </View>
        <Button label={anyone ? "✓ Anyone can ask to join" : "Let strangers ask to join"} selected={anyone} onPress={() => setAnyone(!anyone)} />
        {anyone ? (
          <>
            <Body muted>An open room is listed for strangers, so only adults can open one. This is a self-declaration.</Body>
            <Button label={adult ? "✓ I am 18 or older" : "I confirm that I am 18 or older"} selected={adult} onPress={() => setAdult(!adult)} />
            <Button label={approve ? "✓ I approve each person" : "I approve each person"} selected={approve} onPress={() => setApprove(!approve)} />
          </>
        ) : null}
        <Button label="Create room" disabled={busy} onPress={() => void create(false)} />
        <Button label="Play with a bot" kind={BUTTON.SECONDARY} disabled={busy} onPress={() => void create(true)} />
      </Card>
      {browsing ? <OpenRooms onClose={() => setBrowsing(false)} onPick={(picked) => { setBrowsing(false); setCode(picked); void join(picked); }} /> : null}
    </>
  );
}
