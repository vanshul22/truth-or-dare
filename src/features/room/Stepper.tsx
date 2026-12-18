"use client";

import { useId } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";

type StepperProps = { label: string; value: number; min: number; max: number; onChange: (value: number) => void; disabled?: boolean; hint?: string };

/** Minus, value, plus: one command per tap, so it never floods the room the way a dragged slider would. */
export function Stepper({ label, value, min, max, onChange, disabled, hint }: StepperProps) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <span id={id} className="text-sm font-semibold text-muted">
        {label}
      </span>
      <div role="group" aria-labelledby={id} className="flex items-center gap-3">
        <Button variant={BUTTON_VARIANT.SECONDARY} aria-label={`Fewer: ${label}`} disabled={disabled || value <= min} onClick={() => onChange(value - 1)} className="size-11 px-0">
          <Icon icon={ICON.MINUS} />
        </Button>
        <output aria-live="polite" className="min-w-10 text-center font-display text-2xl font-extrabold tabular-nums">
          {value}
        </output>
        <Button variant={BUTTON_VARIANT.SECONDARY} aria-label={`More: ${label}`} disabled={disabled || value >= max} onClick={() => onChange(value + 1)} className="size-11 px-0">
          <Icon icon={ICON.ADD} />
        </Button>
      </div>
      {hint ? <p className="text-sm text-muted">{hint}</p> : null}
    </div>
  );
}
