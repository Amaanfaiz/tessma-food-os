import { useId, type InputHTMLAttributes, type ReactNode } from "react";

/** A checkbox with a 44px tall clickable row and an optional description. */
export function Checkbox({
  label,
  description,
  ...rest
}: { label: ReactNode; description?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-start gap-3 py-1">
      <input
        id={id}
        type="checkbox"
        aria-describedby={description ? `${id}-desc` : undefined}
        className="mt-1 size-5 shrink-0 accent-primary-600"
        {...rest}
      />
      <div>
        <label htmlFor={id} className="font-medium text-ink">
          {label}
        </label>
        {description && (
          <p id={`${id}-desc`} className="text-sm text-ink-muted">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}
