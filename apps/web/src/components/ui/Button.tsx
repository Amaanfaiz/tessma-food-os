import type { ButtonHTMLAttributes, Ref } from "react";
import { cx } from "./cx";

type Variant = "primary" | "accent" | "secondary" | "ghost" | "danger" | "remove";
type Size = "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary-600 text-on-primary hover:bg-primary-700",
  // Brand-coloured: inside a BrandTheme, uses that brand's accent with computed readable text.
  accent: "bg-accent text-on-accent hover:brightness-110",
  secondary: "border border-border-strong bg-surface text-ink hover:bg-canvas",
  ghost: "text-ink hover:bg-canvas",
  remove: "text-danger-700 hover:bg-danger-50",
  danger: "bg-danger-700 text-surface hover:bg-danger-600",
};

const SIZES: Record<Size, string> = {
  md: "min-h-11 px-4 text-base", // 44px: comfortable touch target
  lg: "min-h-12 px-6 text-lg",
};

/** The look of a button, for links that need it. */
export function buttonClass({ variant = "primary", size = "md", fullWidth = false }: { variant?: Variant; size?: Size; fullWidth?: boolean } = {}) {
  return cx(
    "inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-colors",
    VARIANTS[variant],
    SIZES[size],
    fullWidth && "w-full",
  );
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
  /** Shows a busy label and blocks repeat presses (e.g. while checkout is saving). */
  loading?: boolean;
  loadingLabel?: string;
};

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  loadingLabel = "Please wait…",
  disabled,
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(buttonClass({ variant, size, fullWidth }), "disabled:cursor-not-allowed disabled:opacity-60", className)}
      {...rest}
    >
      {loading ? loadingLabel : children}
    </button>
  );
}
