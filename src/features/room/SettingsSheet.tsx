"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { GameSettingsEditor, SettingsSummary } from "./GameSettings";

/** Loaded the first time the "My preferences" tab opens. */
const PreferencesPanel = lazy(() => import("@/components/PreferencesPanel").then((module) => ({ default: module.PreferencesPanel })));

const TAB = { GAME: "game", PREFERENCES: "preferences" } as const;
type Tab = (typeof TAB)[keyof typeof TAB];

type Props = { room: RoomSnapshot; isHost: boolean; send: (command: CommandInput) => Promise<CommandResult>; compact?: boolean };

/**
 * Two tabs: the room's game settings (editable by the host, read only for everyone else) and this
 * person's own preferences. On a phone it rises from the bottom edge like a sheet.
 */
export function SettingsSheet({ room, isHost, send, compact = false }: Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>(TAB.GAME);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  const tabClass = (value: Tab) =>
    `inline-flex min-h-11 flex-1 items-center justify-center rounded-control px-3 text-sm font-semibold ${tab === value ? "bg-primary text-on-primary" : "bg-surface text-text border border-border"}`;

  return (
    <>
      <Button variant={BUTTON_VARIANT.SECONDARY} aria-haspopup="dialog" onClick={() => setOpen(true)} icon={<Icon icon={ICON.SETTINGS} />}>
        <span className={compact ? "sr-only min-[420px]:not-sr-only" : undefined}>{isHost ? "Game settings" : "View settings"}</span>
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="room-settings-title"
        onClose={() => setOpen(false)}
        onClick={(event) => event.target === dialog.current && dialog.current?.close()}
        className="m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-visible bg-transparent p-0 text-text backdrop:bg-black/60 sm:m-auto sm:w-[min(42rem,calc(100vw-1.5rem))]"
      >
        {open ? (
          <div className="card flex max-h-[94dvh] flex-col rounded-b-none pb-[env(safe-area-inset-bottom)] sm:rounded-b-card">
            <div className="flex items-center justify-between gap-3 p-4 pb-3 sm:p-5 sm:pb-3">
              <h2 id="room-settings-title" className="font-display text-2xl font-bold">
                Settings
              </h2>
              <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => dialog.current?.close()}>
                Done
              </Button>
            </div>
            <div role="tablist" aria-label="Settings" className="flex gap-2 px-4 sm:px-5">
              <button role="tab" type="button" id="tab-game" aria-selected={tab === TAB.GAME} aria-controls="panel-game" className={tabClass(TAB.GAME)} onClick={() => setTab(TAB.GAME)}>
                Game
              </button>
              <button role="tab" type="button" id="tab-prefs" aria-selected={tab === TAB.PREFERENCES} aria-controls="panel-prefs" className={tabClass(TAB.PREFERENCES)} onClick={() => setTab(TAB.PREFERENCES)}>
                My preferences
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5" tabIndex={0} role="region" aria-label="Settings">
              {tab === TAB.GAME ? (
                <div role="tabpanel" id="panel-game" aria-labelledby="tab-game">
                  {isHost ? (
                    <GameSettingsEditor room={room} send={send} />
                  ) : (
                    <div className="grid gap-4">
                      <p className="text-muted">Only the host can change these. You&apos;ll see updates here as they happen.</p>
                      <SettingsSummary room={room} />
                    </div>
                  )}
                </div>
              ) : (
                <div role="tabpanel" id="panel-prefs" aria-labelledby="tab-prefs">
                  <Suspense fallback={<p className="text-muted">Loading…</p>}>
                    <PreferencesPanel />
                  </Suspense>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
