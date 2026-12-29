import { cx } from "./cx";

/** Tessma's mark: a plate in four parts. A draft, until the business gives us its own. Decorative: the name is beside it. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 108 100" fill="currentColor" className={cx("size-8 shrink-0 text-gold", className)}>
      <path d="M48 48H7A41 41 0 0 1 42 7.4A5 5 0 0 1 48 12.4Z" />
      <path d="M62 40V6A5 5 0 0 1 68 1A41 41 0 0 1 103 34A5 5 0 0 1 98 40Z" />
      <path d="M48 56V91.6A5 5 0 0 1 42 96.6A41 41 0 0 1 7 56Z" />
      <path d="M56 56H91.6A5 5 0 0 1 96.6 62A41 41 0 0 1 62 96.6A5 5 0 0 1 56 91.6Z" />
    </svg>
  );
}
