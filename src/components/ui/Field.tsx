"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { ICON } from "@/icons/icons";
import { Icon } from "./Icon";

/** Error text stays in the normal text colour (accent colours only guarantee 3:1); the icon carries the warning colour. */
function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-2 text-sm font-semibold">
      <Icon icon={ICON.WARNING} size={18} className="mt-0.5 text-dare" />
      <span>{children}</span>
    </p>
  );
}

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "id"> & {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  hint?: string;
  error?: string | null;
  /** Shown to the right of the label, e.g. a character counter. */
  aside?: ReactNode;
  /** A button that belongs to this box. It shares the box's row, so a hint or an error below never pushes them apart. */
  action?: ReactNode;
};

/** A labelled text box. The hint and the error are tied to the input so screen readers read them with it. */
export function TextField({ label, value, onValueChange, hint, error, aside, action, className = "", ...rest }: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        {aside ? <span className="text-sm text-muted tabular-nums">{aside}</span> : null}
      </div>
      {/* Stacked on a phone, side by side from there up. */}
      <div className="grid gap-3 sm:grid-flow-col sm:grid-cols-[minmax(0,1fr)] sm:auto-cols-max">
        <input
          id={id}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`min-h-12 w-full min-w-0 rounded-control border-2 bg-surface px-4 text-lg text-text placeholder:text-muted ${error ? "border-dare" : "border-border"} focus-visible:border-primary ${className}`}
          {...rest}
        />
        {action}
      </div>
      {hint ? (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}

type CheckFieldProps = { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; error?: string | null };

/** A real checkbox with a large hit area, for confirmations. */
export function CheckField({ label, checked, onChange, error }: CheckFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="mt-0.5 size-6 shrink-0 cursor-pointer accent-primary"
        />
        <span className="font-semibold">{label}</span>
      </label>
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
