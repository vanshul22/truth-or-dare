"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AgeAttestation, ATTESTATION_ROLE } from "@/components/AgeAttestation";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Controls";
import { TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { useIsClient } from "@/hooks/useIsClient";
import { ICON } from "@/icons/icons";
import { RoomNotFound } from "@/illustrations/RoomNotFound";
import { getPrefsStore, usePrefs } from "@/prefs/usePrefs";
import { isValidRoomCode } from "../../../shared/game/room-code";
import { NICKNAME_MAX_LENGTH } from "../../../shared/game/constants";
import { ERROR_CODE } from "../../../shared/protocol/errors";
import { API_FAILURE, describeFailure, isRetryable } from "./api";
import { recallSeat, tabStore } from "./browser";
import { QUERY, ROUTES, roomHref } from "./constants";
import { codeProblem, extractRoomCode, joinProblem, roomAvailability, saveJoinIntent, type JoinIntent } from "./join";
import { OpenRooms } from "./OpenRooms";
import { RoomSummary } from "./RoomSummary";
import { LOOKUP_PHASE, useRoomInfo } from "./useRoomInfo";
import type { RoomInfoResponse } from "../../../shared/protocol/rooms";

/** The nickname (and, for 18+ rooms, the confirmation) a visitor fills in. `onReady` runs once the intent is stored; by default it opens the room page. */
export function JoinDetails({ info, onReady }: { info: RoomInfoResponse; onReady?: (intent: JoinIntent) => void }) {
  const router = useRouter();
  const { setPrefs } = usePrefs();
  const [nickname, setNickname] = useState(() => getPrefsStore().getState().lastNickname);
  const [ageAttested, setAgeAttested] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const availability = roomAvailability(info);
  const problem = joinProblem(info, { nickname, ageAttested });
  const nicknameError = attempted ? joinProblem({ adultsOnly: false }, { nickname, ageAttested }) : null;
  const ageError = attempted && info.adultsOnly && !ageAttested && !nicknameError ? problem : null;

  function onJoin() {
    if (problem) return setAttempted(true);
    const intent: JoinIntent = { code: info.code, nickname: nickname.trim(), ageAttested: info.adultsOnly && ageAttested };
    saveJoinIntent(tabStore(), intent);
    setPrefs({ lastNickname: nickname.trim().slice(0, NICKNAME_MAX_LENGTH) });
    if (onReady) onReady(intent);
    else router.push(roomHref(info.code));
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onJoin();
      }}
      className="grid gap-5"
    >
      <TextField
        label="Your nickname"
        value={nickname}
        onValueChange={setNickname}
        error={nicknameError}
        hint="2 to 20 characters. Other players will see this name."
        aside={`${Array.from(nickname).length}/${NICKNAME_MAX_LENGTH}`}
        autoComplete="nickname"
        autoCapitalize="words"
        spellCheck={false}
        enterKeyHint="go"
      />
      {info.adultsOnly ? (
        <AgeAttestation role={info.isAdult ? ATTESTATION_ROLE.GUEST : ATTESTATION_ROLE.OPEN_GUEST} checked={ageAttested} onChange={setAgeAttested} error={ageError} />
      ) : null}
      <div>
        <Button type="submit" disabled={!availability.canJoin} icon={<Icon icon={ICON.DOOR} />}>
          {info.needsApproval ? "Ask to join" : "Join room"}
        </Button>
      </div>
    </form>
  );
}

/** The two ways in: a code from someone, or a room that is looking for players. */
const JOIN_WAY = { CODE: "code", OPEN: "open" } as const;
type JoinWay = (typeof JOIN_WAY)[keyof typeof JOIN_WAY];

const WAY_OPTIONS = [
  { value: JOIN_WAY.CODE, label: "With a code", icon: <Icon icon={ICON.KEY} /> },
  { value: JOIN_WAY.OPEN, label: "Random group", icon: <Icon icon={ICON.PEOPLE} /> },
];

/** Enter a room code (or follow an invite link), or pick an open room; see what it is, then pick a nickname. */
export function JoinFlow() {
  const params = useSearchParams();
  const urlCode = extractRoomCode(params.get(QUERY.CODE) ?? "");
  const [typed, setTyped] = useState(urlCode);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [typedError, setTypedError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [changing, setChanging] = useState(false);
  const [way, setWay] = useState<JoinWay>(JOIN_WAY.CODE);
  /** Chosen from the list of open rooms, so there is no code to type: the way back is to the list. */
  const [picked, setPicked] = useState(false);
  const client = useIsClient();

  const code = submitted ?? (isValidRoomCode(urlCode) ? urlCode : null);
  const lookup = useRoomInfo(code, attempt);
  const seat = client && code ? recallSeat(code) : null;

  function onFind() {
    const problem = codeProblem(typed);
    setTypedError(problem);
    if (!problem) {
      setSubmitted(typed);
      setAttempt((value) => value + 1);
    }
  }

  function onPick(roomCode: string) {
    setTyped(roomCode);
    setTypedError(null);
    setSubmitted(roomCode);
    setAttempt((value) => value + 1);
    setPicked(true);
    setWay(JOIN_WAY.CODE);
  }

  function onWay(next: JoinWay) {
    setWay(next);
    setPicked(false);
  }

  const notFound = lookup.phase === LOOKUP_PHASE.FAILED && lookup.failure.kind === API_FAILURE.SERVER && lookup.failure.code === ERROR_CODE.ROOM_NOT_FOUND;

  /** Came by invite link and the room is there: the code box would only push the nickname off the screen. */
  const invited = !changing && submitted === null && code !== null && lookup.phase === LOOKUP_PHASE.READY;

  return (
    <div className="grid gap-6">
      {invited ? null : picked ? (
        <div>
          <Button variant={BUTTON_VARIANT.GHOST} onClick={() => onWay(JOIN_WAY.OPEN)} icon={<Icon icon={ICON.ARROW_BACK} />}>
            Back to open rooms
          </Button>
        </div>
      ) : (
        <Segmented label="How do you want to join?" value={way} options={WAY_OPTIONS} onChange={onWay} />
      )}

      {way === JOIN_WAY.OPEN && !invited ? <OpenRooms active onPick={onPick} /> : null}

      {invited || picked || way !== JOIN_WAY.CODE ? null : (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            onFind();
          }}
          className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
        >
          <TextField
            label="Room code"
            value={typed}
            onValueChange={(value) => setTyped(extractRoomCode(value))}
            error={typedError}
            placeholder="K7M2QX"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={200}
            className="text-center font-mono text-2xl font-bold tracking-[0.3em] uppercase"
          />
          <Button type="submit" icon={<Icon icon={ICON.KEY} />} className="sm:mb-0">
            Find room
          </Button>
        </form>
      )}

      <div aria-live="polite" className={way === JOIN_WAY.CODE || invited ? "grid gap-5" : "hidden"}>
        {lookup.phase === LOOKUP_PHASE.LOADING ? (
          <p className="flex items-center gap-2 text-muted">
            <Icon icon={ICON.LOADING} className="motion-loop animate-spin" /> Looking for that room…
          </p>
        ) : null}

        {lookup.phase === LOOKUP_PHASE.FAILED ? (
          <div className="card grid justify-items-center gap-3 p-6 text-center">
            {notFound ? <RoomNotFound className="max-w-48" /> : null}
            <p className="font-semibold">{describeFailure(lookup.failure)}</p>
            {isRetryable(lookup.failure) ? (
              <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => setAttempt((value) => value + 1)}>
                Try again
              </Button>
            ) : null}
            <Link href={ROUTES.HOME} className="btn inline-flex min-h-11 items-center justify-center border border-border bg-surface px-5 font-semibold">
              Go to home
            </Link>
          </div>
        ) : null}

        {lookup.phase === LOOKUP_PHASE.READY ? (
          <>
            <RoomSummary info={lookup.info} />
            {seat ? (
              <div className="card grid gap-3 p-4">
                <p className="font-semibold">This browser already has a seat in this room.</p>
                <div>
                  <Link href={roomHref(lookup.info.code)} className="btn btn-primary inline-flex min-h-11 items-center bg-primary px-5 font-semibold text-on-primary">
                    Go to the room
                  </Link>
                </div>
              </div>
            ) : roomAvailability(lookup.info).canJoin ? (
              <JoinDetails info={lookup.info} />
            ) : (
              <p role="alert" className="rounded-control border-2 border-dare bg-surface px-4 py-3 font-semibold">
                {roomAvailability(lookup.info).reason}
              </p>
            )}
          </>
        ) : null}
      </div>

      {invited ? (
        <div>
          <Button variant={BUTTON_VARIANT.GHOST} onClick={() => setChanging(true)} icon={<Icon icon={ICON.KEY} />}>
            Use a different code
          </Button>
        </div>
      ) : null}
    </div>
  );
}
