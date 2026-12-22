import { cx } from "./cx";

/** Simple line icons, drawn here so there is no icon font or package to load. */
const PATHS = {
  "arrow-left": "M19 12H5m6-6-6 6 6 6",
  "arrow-right": "M5 12h14m-6-6 6 6-6 6",
  check: "m5 12.5 4.5 4.5L19 7.5",
  close: "M6 6l12 12M18 6 6 18",
  alert: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4.5v5.5m0 3.2v.1",
  bag: "M5 8h14l-1 12H6L5 8Zm3.5 0V7a3.5 3.5 0 0 1 7 0v1",
  shop: "M4 10v10h16V10M3 10l2-6h14l2 6H3Zm7 10v-5h4v5",
  pot: "M5 10h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-7Zm-2 2h2m14 0h2M9 7V4m3 3V3m3 4V4",
} as const;

export type IconName = keyof typeof PATHS;

/** Always decorative: the words next to it carry the meaning. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx("size-5 shrink-0", className)}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
