import type { InputHTMLAttributes } from "react";
import { cx } from "./cx";

/** A radio button or checkbox whose whole row can be pressed. Teal when chosen, whatever the brand: red would read as an error. */
export function ChoiceRow({
  label,
  detail,
  note,
  invalid = false,
  ...rest
}: { type: "radio" | "checkbox"; label: string; detail?: string; /** Smaller, under the label. */ note?: string; invalid?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label
      className={cx(
        "flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-md border bg-surface px-4 py-2 text-ink",
        "has-checked:border-primary-600 has-checked:bg-primary-50 has-checked:ring-1 has-checked:ring-primary-600",
        invalid ? "border-danger-600" : "border-border-strong",
      )}
    >
      <span className="flex items-center gap-3 font-semibold">
        <input className="size-5 shrink-0 accent-primary-600" {...rest} />
        <span className="flex flex-col">
          {label}
          {note && <span className="text-sm font-normal">{note}</span>}
        </span>
      </span>
      {detail && <span className="tabular-nums">{detail}</span>}
    </label>
  );
}
