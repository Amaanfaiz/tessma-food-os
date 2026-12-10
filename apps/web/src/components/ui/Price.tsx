import { formatPence } from "@/lib/money";
import { cx } from "./cx";

/** A price from integer pence. `was` shows a struck-through previous price with an accessible label. */
export function Price({ pence, was, className }: { pence: number; was?: number; className?: string }) {
  return (
    <span className={cx("font-semibold tabular-nums", className)}>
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
