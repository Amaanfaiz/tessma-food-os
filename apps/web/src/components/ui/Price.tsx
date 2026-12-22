import { formatPence } from "@/lib/money";
import { cx } from "./cx";

const WEIGHTS = { normal: "font-normal", semibold: "font-semibold", bold: "font-bold" };

/** A price from integer pence. `was` shows a struck-through previous price with an accessible label. */
export function Price({
  pence,
  was,
  weight = "semibold",
  className,
}: {
  pence: number;
  was?: number;
  /** A prop, not a class: two weight classes would clash. */
  weight?: keyof typeof WEIGHTS;
  className?: string;
}) {
  return (
    <span className={cx(WEIGHTS[weight], "tabular-nums", className)}>
      {was !== undefined && was > pence && (
        <>
          <span className="sr-only">Was {formatPence(was)}, now </span>
          <s aria-hidden="true" className="mr-1.5 font-normal text-ink-muted">
            {formatPence(was)}
          </s>
        </>
      )}
      {formatPence(pence)}
    </span>
  );
}
