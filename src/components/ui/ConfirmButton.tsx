"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, BUTTON_VARIANT, type ButtonVariant } from "./Button";

/** How long the second tap stays armed. Touch browsers do not always focus a button, so blur alone is not enough. */
const DISARM_AFTER_MS = 5000;

type Props = {
  /** What the button says before the first tap. */
  children: ReactNode;
  /** What it says after the first tap: a whole sentence, so the change is plain to see. */
  confirmText: string;
  onConfirm: () => void;
  variant: ButtonVariant;
  icon: ReactNode;
};

/** Takes a second tap, so a slip does not end the game or drop someone out of it. */
export function ConfirmButton({ children, confirmText, onConfirm, variant, icon }: Props) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), DISARM_AFTER_MS);
    return () => clearTimeout(timer);
  }, [armed]);

  function press() {
    if (!armed) return setArmed(true);
    setArmed(false);
    onConfirm();
  }

  return (
    <Button variant={armed ? BUTTON_VARIANT.DARE : variant} onClick={press} onBlur={() => setArmed(false)} icon={icon} className="whitespace-nowrap">
      {armed ? confirmText : children}
    </Button>
  );
}
