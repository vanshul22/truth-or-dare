"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { NICKNAME_MAX_LENGTH, NICKNAME_MIN_LENGTH } from "../../../shared/game/constants";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { describeCommandError } from "./copy";
import { seatsLeft } from "./viewModel";

/** Adds virtual seats for friends sharing this screen: type a name, tap Add. */
export function SeatManager({ room, send }: { room: RoomSnapshot; send: (command: CommandInput) => Promise<CommandResult> }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLDivElement>(null);
  const left = seatsLeft(room);
  const trimmed = name.trim();

  async function onAdd() {
    if (Array.from(trimmed).length < NICKNAME_MIN_LENGTH) return setError(`Use at least ${NICKNAME_MIN_LENGTH} characters.`);
    setBusy(true);
    const result = await send({ type: COMMAND_TYPE.SEAT_ADD, nickname: trimmed });
    setBusy(false);
    if (!result.ok) return setError(describeCommandError(result.code));
    setError(null);
    setName("");
    input.current?.querySelector("input")?.focus();
  }

  return (
    <section aria-label="Add players on this screen" className="card grid gap-3 p-4 sm:p-5">
      <h2 className="font-display text-xl font-bold">Add friends on this screen</h2>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void onAdd();
        }}
        className="grid"
      >
        <div ref={input}>
          <TextField
            label="Name"
            value={name}
            onValueChange={(value) => {
              setName(value);
              setError(null);
            }}
            error={error}
            hint={left > 0 ? `${left} ${left === 1 ? "seat" : "seats"} left.` : "The room is full."}
            aside={`${Array.from(name).length}/${NICKNAME_MAX_LENGTH}`}
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            enterKeyHint="done"
            disabled={left === 0}
            action={
              <Button type="submit" disabled={busy || left === 0} icon={<Icon icon={ICON.ADD} />}>
                Add
              </Button>
            }
          />
        </div>
      </form>
    </section>
  );
}
