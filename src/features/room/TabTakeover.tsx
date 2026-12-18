"use client";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { EmptyLobby } from "@/illustrations/EmptyLobby";

/** Shown in a tab while another tab of the same browser is the one connected to the room. */
export function TabTakeover({ code, onUseHere }: { code: string; onUseHere: () => void }) {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-4 text-center">
      <EmptyLobby className="max-w-56" />
      <h1 className="font-display text-3xl font-extrabold">This room is open in another tab</h1>
      <p className="text-muted">
        Room <span className="font-mono font-bold tracking-widest">{code}</span> is already running in another tab of this browser. One tab at a time keeps you from playing against yourself.
      </p>
      <Button onClick={onUseHere} icon={<Icon icon={ICON.DOOR} />}>
        Use here
      </Button>
    </div>
  );
}
