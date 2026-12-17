"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ICON } from "@/icons/icons";
import { Button, BUTTON_VARIANT } from "./ui/Button";
import { Icon } from "./ui/Icon";

/** The panel is a separate download, fetched the first time the dialog opens. */
const PreferencesPanel = lazy(() => import("./PreferencesPanel").then((module) => ({ default: module.PreferencesPanel })));

/**
 * The settings button in the header. The panel is only built once it is opened, so no page pays for it
 * until a person asks. A native dialog gives focus trapping, Escape to close and a backdrop for free.
 */
export function PreferencesDialog() {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  return (
    <>
      <Button variant={BUTTON_VARIANT.GHOST} aria-label="Look and settings" aria-haspopup="dialog" className="px-3" onClick={() => setOpen(true)} icon={<Icon icon={ICON.SETTINGS} size={22} />} />
      <dialog
        ref={dialog}
        aria-labelledby="preferences-title"
        onClose={() => setOpen(false)}
        onClick={(event) => event.target === dialog.current && dialog.current?.close()}
        className="m-auto max-h-[92dvh] w-[min(42rem,calc(100vw-1.5rem))] overflow-visible bg-transparent p-0 text-text backdrop:bg-black/60"
      >
        {open ? (
          <div className="card max-h-[92dvh] overflow-y-auto p-5 sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 id="preferences-title" className="font-display text-2xl font-bold">
                My preferences
              </h2>
              <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => dialog.current?.close()}>
                Done
              </Button>
            </div>
            <Suspense fallback={<p className="text-muted">Loading…</p>}>
              <PreferencesPanel />
            </Suspense>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
