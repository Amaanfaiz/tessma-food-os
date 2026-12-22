import { useId, type SelectHTMLAttributes } from "react";
import { cx } from "./cx";

/** A labelled drop-down list, with its error announced like the one of a TextField. */
export function SelectField({
  label,
  error,
  children,
  ...rest
}: { label: string; error?: string; name: string } & Omit<SelectHTMLAttributes<HTMLSelectElement>, "name">) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-semibold text-ink">
        {label}
      </label>
      {error && (
        <p id={`${id}-error`} className="text-sm font-semibold text-danger-700">
          <span aria-hidden="true">! </span>
          {error}
        </p>
      )}
      <select
        {...rest}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cx("min-h-12 w-full rounded-md border bg-surface px-3 text-base text-ink", error ? "border-danger-600" : "border-border-strong")}
      >
        {children}
      </select>
    </div>
  );
}
