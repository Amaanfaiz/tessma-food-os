"use client";

import { useId, type Ref } from "react";

/** − 2 + control. Buttons are labelled for screen readers; the count is announced on change. */
export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 20,
  label,
  increaseRef,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  /** What is being counted, e.g. "Double Smash Burger". */
  label: string;
  /** The + button, for moving the keyboard focus to it. */
  increaseRef?: Ref<HTMLButtonElement>;
}) {
  const id = useId();
  const btn =
    "inline-flex size-11 items-center justify-center rounded-control text-xl font-semibold text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div role="group" aria-labelledby={`${id}-label`} className="inline-flex items-center rounded-control border border-border-strong bg-surface">
      <span id={`${id}-label`} className="sr-only">
        Quantity of {label}
      </span>
      <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`Decrease quantity of ${label}`}>
        −
      </button>
      <output aria-live="polite" className="min-w-8 text-center text-ink text-lg font-semibold tabular-nums">
        {value}
      </output>
      <button ref={increaseRef} type="button" className={btn} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`Increase quantity of ${label}`}>
        +
      </button>
    </div>
  );
}
