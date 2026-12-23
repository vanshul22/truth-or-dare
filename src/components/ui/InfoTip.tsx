"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";

const POINTER = { MOUSE: "mouse" } as const;
const KEY = { ESCAPE: "Escape" } as const;
/** Long enough to move the mouse from the button down to the text. */
const LEAVE_DELAY_MS = 200;

/**
 * An "i" button that explains a setting. A mouse can hover it; a finger or keyboard presses it. The text
 * spans the nearest `relative` ancestor, which keeps it on screen on a narrow phone.
 */
export function InfoTip({ label, text }: { label: string; text: string }) {
  const id = useId();
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const open = pinned || hovered;

  useEffect(() => () => clearTimeout(leaving.current), []);

  function enter(event: PointerEvent) {
    if (event.pointerType !== POINTER.MOUSE) return;
    clearTimeout(leaving.current);
    setHovered(true);
  }
  function leave() {
    leaving.current = setTimeout(() => setHovered(false), LEAVE_DELAY_MS);
  }
  function close() {
    setPinned(false);
    setHovered(false);
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== KEY.ESCAPE || !open) return;
    // Otherwise Escape would also close the settings sheet around it.
    event.preventDefault();
    close();
  }

  return (
    <>
      <button
        type="button"
        aria-label={`About ${label}`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => (pinned ? close() : setPinned(true))}
        onBlur={close}
        onKeyDown={onKeyDown}
        onPointerEnter={enter}
        onPointerLeave={leave}
        className="-my-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted hover:text-primary focus-visible:outline-3 focus-visible:outline-primary"
      >
        <Icon icon={ICON.INFO} size={20} />
      </button>
      {open ? (
        <span id={id} role="tooltip" onPointerEnter={enter} onPointerLeave={leave} className="absolute inset-x-0 top-full z-20 mt-1 block rounded-control border-2 border-primary bg-surface px-3 py-2 text-sm font-normal text-text shadow-card">
          {text}
        </span>
      ) : null}
    </>
  );
}
