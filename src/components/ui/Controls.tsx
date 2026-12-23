"use client";

import { useId, type ReactNode } from "react";
import { InfoTip } from "./InfoTip";

type SegmentedOption<T extends string> = { value: T; label: string; icon?: ReactNode };

type SegmentedProps<T extends string> = {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  /** What the setting does, shown by an "i" button. */
  info?: string;
};

/** A row of mutually exclusive choices, built on real radio inputs so keyboards and screen readers just work. */
export function Segmented<T extends string>({ label, value, options, onChange, disabled = false, info }: SegmentedProps<T>) {
  const name = useId();
  return (
    <fieldset className="relative min-w-0" aria-labelledby={info ? `${name}-label` : undefined}>
      {info ? (
        // A legend would put the button's name inside the group's name, so the title is an ordinary line here.
        <div className="mb-2 flex items-center justify-between gap-2">
          <span id={`${name}-label`} className="text-sm font-semibold text-muted">
            {label}
          </span>
          <InfoTip label={label} text={info} />
        </div>
      ) : (
        <legend className="mb-2 text-sm font-semibold text-muted">{label}</legend>
      )}
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="btn motion-lift inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 border border-border bg-surface px-4 text-sm font-semibold has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary has-disabled:opacity-50 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
          >
            <input type="radio" name={name} value={option.value} checked={option.value === value} disabled={disabled} onChange={() => onChange(option.value)} className="sr-only" />
            {option.icon}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type ToggleProps = { label: string; checked: boolean; onChange: (checked: boolean) => void; description?: string; icon?: ReactNode; disabled?: boolean; info?: string };

/** An on/off switch with a visible label, as a real checkbox with the switch role. */
export function Toggle({ label, checked, onChange, description, icon, disabled = false, info }: ToggleProps) {
  const id = useId();
  return (
    <div className="relative flex min-h-11 items-center justify-between gap-3">
      <label htmlFor={id} className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2">
        {icon}
        <span>
          <span className="block font-semibold">{label}</span>
          {description ? <span className="block text-sm text-muted">{description}</span> : null}
        </span>
      </label>
      {info ? <InfoTip label={label} text={info} /> : null}
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="disabled:opacity-50 relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full border border-border bg-surface transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-5 before:rounded-full before:bg-muted before:transition-transform checked:border-primary checked:bg-primary checked:before:translate-x-5 checked:before:bg-on-primary"
      />
    </div>
  );
}

type SliderProps = { label: string; value: number; min: number; max: number; onChange: (value: number) => void; disabled?: boolean; info?: string };

export function Slider({ label, value, min, max, onChange, disabled, info }: SliderProps) {
  const id = useId();
  return (
    <div className="relative flex min-h-11 items-center gap-3">
      <label htmlFor={id} className="w-20 shrink-0 text-sm font-semibold text-muted">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-11 w-full min-w-0 accent-primary disabled:opacity-40"
      />
      <output htmlFor={id} className="w-10 text-right text-sm tabular-nums text-muted">
        {value}
      </output>
      {info ? <InfoTip label={label} text={info} /> : null}
    </div>
  );
}
