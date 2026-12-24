import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cx } from "./cx";

type Common = { label: string; hint?: string; error?: string; name: string };
/** `trailing`: a short button at the end of the box. */
type InputProps = Common & { multiline?: false; trailing?: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, "name">;
type AreaProps = Common & { multiline: true } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "name">;

const FIELD =
  "w-full rounded-md border bg-surface px-3 py-2.5 text-base text-ink placeholder:text-ink-muted aria-invalid:border-danger-600";

/**
 * A labelled input with optional hint and error. The error is announced with the field
 * (aria-describedby) and marks it invalid; the label is always visible (WCAG 2.2: 3.3.2).
 */
export function TextField(props: InputProps | AreaProps) {
  const id = useId();
  const { label, hint, error, className, multiline, trailing, ...rest } = { trailing: undefined, ...props };
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const shared = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    className: cx(FIELD, error ? "border-danger-600" : "border-border-strong", className),
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-semibold text-ink">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm font-semibold text-danger-700">
          <span aria-hidden="true">! </span>
          {error}
        </p>
      )}
      {multiline ? (
        <textarea {...(rest as Omit<AreaProps, keyof Common | "multiline">)} name={props.name} rows={3} {...shared} />
      ) : (
        <div className="relative">
          <input {...(rest as Omit<InputProps, keyof Common | "multiline" | "trailing">)} name={props.name} {...shared} />
          {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
        </div>
      )}
    </div>
  );
}
