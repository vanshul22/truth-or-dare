"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { publicEnv } from "@/config/env";
import { useIsClient } from "@/hooks/useIsClient";
import { ICON } from "@/icons/icons";
import { usePrefs } from "@/prefs/usePrefs";
import { NICKNAME_MAX_LENGTH } from "../../../shared/game/constants";
import { ROOM_MODE } from "../../../shared/game/enums";
import { createRoomsApi, describeFailure } from "./api";
import { currentDeviceId, rememberSeat } from "./browser";
import { roomHref } from "./constants";
import { nicknameProblem } from "./wizard";

/** For someone playing on their own: a name, one tap, and a room with a computer player already in it. */
export function QuickBot() {
  const router = useRouter();
  const { prefs, setPrefs } = usePrefs();
  const client = useIsClient();
  // Until something is typed, the box shows the nickname used last time.
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nickname = typed ?? (client ? prefs.lastNickname : "");

  async function start() {
    if (busy) return;
    const problem = nicknameProblem(nickname);
    setError(problem);
    if (problem) return;
    setBusy(true);
    const result = await createRoomsApi(publicEnv.realtimeUrl).createRoom({ mode: ROOM_MODE.REMOTE, isAdult: false, nickname: nickname.trim(), deviceId: currentDeviceId(), ageAttested: false, bot: true });
    if (!result.ok) {
      setBusy(false);
      return setError(describeFailure(result.failure));
    }
    const { code, playerId, token, epoch } = result.data;
    rememberSeat({ code, playerId, token, epoch, isHost: true });
    setPrefs({ lastNickname: nickname.trim().slice(0, NICKNAME_MAX_LENGTH) });
    router.push(roomHref(code));
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void start();
      }}
      className="grid w-full max-w-sm text-left"
    >
      <TextField
        label="On your own? Play with a bot"
        value={nickname}
        onValueChange={(value) => {
          setTyped(value);
          setError(null);
        }}
        error={error}
        placeholder="Your nickname"
        autoComplete="off"
        maxLength={NICKNAME_MAX_LENGTH}
        action={
          <Button type="submit" variant={BUTTON_VARIANT.SECONDARY} disabled={busy} icon={<Icon icon={ICON.BOT} />}>
            Play
          </Button>
        }
      />
    </form>
  );
}
