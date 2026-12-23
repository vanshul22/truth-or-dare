"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useIsClient } from "@/hooks/useIsClient";
import { ICON } from "@/icons/icons";
import { RoomNotFound } from "@/illustrations/RoomNotFound";
import { CONNECTION } from "@/realtime/constants";
import { ENTRY_KIND, type Entry } from "@/realtime/roomClient";
import { TAB_STATE } from "@/realtime/tabGuard";
import { isValidRoomCode, normalizeRoomCode } from "../../../shared/game/room-code";
import { ROOM_STATUS } from "../../../shared/game/enums";
import { ERROR_CODE } from "../../../shared/protocol/errors";
import { API_FAILURE, describeFailure, isRetryable } from "../entry/api";
import { forgetSeat, recallSeat, tabStore } from "../entry/browser";
import { QUERY, ROUTES } from "../entry/constants";
import { JoinDetails } from "../entry/JoinFlow";
import { peekJoinIntent, roomAvailability } from "../entry/join";
import type { RoomSession } from "../entry/session";
import { RoomSummary } from "../entry/RoomSummary";
import { LOOKUP_PHASE, useRoomInfo } from "../entry/useRoomInfo";
import { ConnectionBanner } from "./ConnectionBanner";
import { EndScreen } from "./EndScreen";
import { chatAvailable } from "./chatView";
import { ReactionLayer } from "./Reactions";
import { InGame } from "./InGame";
import { Lobby } from "./Lobby";
import { NoticeToasts } from "./NoticeToasts";
import { PhotoContext, type PhotoApi } from "./photoContext";
import { useSoundUnlock } from "../party/usePartyMoments";
import { TabTakeover } from "./TabTakeover";
import { useRoomController } from "./useRoomController";

const LINK_PRIMARY = "btn btn-primary inline-flex min-h-11 items-center justify-center bg-primary px-5 font-semibold text-on-primary";
const LINK = "btn inline-flex min-h-11 items-center justify-center border border-border bg-surface px-5 font-semibold";

function Message({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-4 text-center">
      <RoomNotFound className="max-w-48" />
      <h1 className="font-display text-3xl font-extrabold">{title}</h1>
      <p className="text-muted">{body}</p>
      <div className="flex flex-wrap justify-center gap-3">{children}</div>
    </div>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <p role="status" className="mx-auto flex max-w-md items-center justify-center gap-2 py-16 text-muted">
      <Icon icon={ICON.LOADING} className="motion-loop animate-spin" /> {text}
    </p>
  );
}

type Chosen = { entry: Entry; session: RoomSession | null };

/** Where this browser stands: holding a seat already, or carrying a join request from the join page. */
function storedEntry(code: string): Chosen | null {
  const seat = recallSeat(code);
  if (seat) return { entry: { kind: ENTRY_KIND.RESUME, playerId: seat.playerId, token: seat.token }, session: seat };
  const intent = peekJoinIntent(tabStore(), code);
  return intent ? { entry: { kind: ENTRY_KIND.JOIN, nickname: intent.nickname, ageAttested: intent.ageAttested }, session: null } : null;
}

function LiveRoom({ code, chosen }: { code: string; chosen: Chosen }) {
  const { controller, state } = useRoomController(code, chosen.entry, chosen.session);
  useSoundUnlock();
  const { tab, client } = state;
  const room = client.room;
  const allowPhotos = room?.settings.allowPhotos ?? false;
  const [seenChatId, setSeenChatId] = useState<string | null>(null);
  const [muted, setMuted] = useState<ReadonlySet<string>>(new Set());
  const photoApi = useMemo<PhotoApi>(
    () => ({
      enabled: allowPhotos,
      urlFor: (player) => (allowPhotos && player.photoRev > 0 ? controller.photoUrlFor(player.id, player.photoRev) : null),
      upload: (playerId, blob) => controller.uploadPhoto(playerId, blob),
    }),
    [controller, allowPhotos],
  );

  if (client.connection === CONNECTION.ENDED && client.endReason) {
    return <EndScreen code={code} reason={client.endReason} refusal={client.refusal} onReconnect={() => controller.reconnect()} />;
  }
  if (tab === TAB_STATE.OTHER_TAB) return <TabTakeover code={code} onUseHere={() => controller.takeOver()} />;
  if (!room && client.waiting) {
    return (
      <>
        <ConnectionBanner connection={client.connection} problem={client.problem} onDismissProblem={() => controller.dismissProblem()} />
        <div className="mx-auto grid max-w-md justify-items-center gap-4 px-4 py-10 text-center">
          <h1 className="font-display text-3xl font-extrabold">Asking the host</h1>
          <Loading text="Waiting for the host to let you in…" />
          <p className="text-muted">Keep this page open. They can see your nickname.</p>
          <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => void controller.leave()} icon={<Icon icon={ICON.LEAVE} />}>
            Cancel request
          </Button>
        </div>
      </>
    );
  }
  if (!room) {
    return (
      <>
        <ConnectionBanner connection={client.connection} problem={client.problem} onDismissProblem={() => controller.dismissProblem()} />
        <Loading text={chosen.entry.kind === ENTRY_KIND.JOIN ? "Joining the room…" : "Opening your room…"} />
      </>
    );
  }

  const props = {
    room,
    me: client.playerId,
    send: (command: Parameters<typeof controller.send>[0]) => controller.send(command),
    onLeave: () => controller.leave(),
    typing: client.typing,
    onTyping: (on: boolean) => controller.sendTyping(on),
    chat: {
      messages: client.chat,
      arrived: client.arrived,
      onSend: (text: string) => controller.sendChat(text),
      onReact: (emoji: Parameters<typeof controller.sendReaction>[0]) => controller.sendReaction(emoji),
      seenId: seenChatId,
      onSeen: setSeenChatId,
      muted,
      onToggleMute: (playerId: string) =>
        setMuted((previous) => {
          const next = new Set(previous);
          if (!next.delete(playerId)) next.add(playerId);
          return next;
        }),
    },
  };
  return (
    <PhotoContext.Provider value={photoApi}>
      <ConnectionBanner connection={client.connection} problem={client.problem} onDismissProblem={() => controller.dismissProblem()} />
      {room.status === ROOM_STATUS.LOBBY ? (
        <div className="px-4 pb-4 sm:py-4">
          <Lobby {...props} />
        </div>
      ) : (
        <InGame {...props} clockOffsetMs={client.clockOffsetMs} />
      )}
      {chatAvailable(room) ? <ReactionLayer reactions={client.reactions} players={room.players} /> : null}
      <NoticeToasts notices={client.notices} onDismiss={(id) => controller.dismissNotices(id)} />
    </PhotoContext.Provider>
  );
}

/** Looks the room up first (so a closed room is a clear message, not a hang), then enters it. */
function RoomEntry({ code }: { code: string }) {
  const [attempt, setAttempt] = useState(0);
  const lookup = useRoomInfo(code, attempt);
  const [chosen, setChosen] = useState<Chosen | null>(() => storedEntry(code));

  if (lookup.phase === LOOKUP_PHASE.FAILED) {
    const gone = lookup.failure.kind === API_FAILURE.SERVER && (lookup.failure.code === ERROR_CODE.ROOM_NOT_FOUND || lookup.failure.code === ERROR_CODE.ROOM_EXPIRED);
    if (gone) forgetSeat(code);
    return (
      <Message title={gone ? "This room has closed" : "We can't open this room"} body={gone ? "Rooms close after a while without activity. Start a new one in a few taps." : describeFailure(lookup.failure)}>
        {!gone && isRetryable(lookup.failure) ? <Button onClick={() => setAttempt((value) => value + 1)}>Try again</Button> : null}
        <Link href={ROUTES.CREATE} className={gone ? LINK_PRIMARY : LINK}>
          Create a room
        </Link>
        <Link href={ROUTES.HOME} className={LINK}>
          Go to home
        </Link>
      </Message>
    );
  }
  if (lookup.phase !== LOOKUP_PHASE.READY) return <Loading text="Looking for your room…" />;

  if (chosen) return <LiveRoom key={code} code={code} chosen={chosen} />;

  const availability = roomAvailability(lookup.info);
  return (
    <div className="mx-auto grid w-full max-w-xl gap-6 px-4 py-6 sm:py-10">
      <div className="grid gap-1">
        <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Join this room</h1>
        <p className="text-muted">Pick a nickname to take a seat.</p>
      </div>
      <RoomSummary info={lookup.info} />
      {availability.canJoin ? (
        <JoinDetails info={lookup.info} onReady={() => setChosen(storedEntry(code))} />
      ) : (
        <p role="alert" className="rounded-control border-2 border-dare bg-surface px-4 py-3 font-semibold">
          {availability.reason}
        </p>
      )}
    </div>
  );
}

/** The room page: a lobby while people gather, then the game. Everything here is one live connection. */
export function RoomPage() {
  const params = useSearchParams();
  const code = normalizeRoomCode(params.get(QUERY.CODE) ?? "");
  const client = useIsClient();

  if (!isValidRoomCode(code)) {
    return (
      <div className="px-4 py-6 sm:py-10">
        <Message title="That link doesn't look right" body="Room codes have 6 letters and numbers. Check the link, or type the code yourself.">
          <Link href={ROUTES.JOIN} className={LINK_PRIMARY}>
            Enter a code
          </Link>
        </Message>
      </div>
    );
  }
  if (!client) return <Loading text="Opening your room…" />;
  return <RoomEntry key={code} code={code} />;
}

