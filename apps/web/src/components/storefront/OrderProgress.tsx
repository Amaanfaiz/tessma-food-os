import { Card } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon";
import { arrivalTime, slotTime } from "@/lib/collection-text";
import type { Expected, OrderStatus, OrderStep } from "@/lib/storefront-types";

type Step = { status: OrderStatus; label: string };
const COOKING: Step[] = [
  { status: "placed", label: "Order placed" },
  { status: "accepted", label: "Order accepted" },
  { status: "preparing", label: "Being prepared" },
];
const COLLECTION: Step[] = [...COOKING, { status: "ready", label: "Ready to collect" }];
const COLLECTED: Step = { status: "completed", label: "Collected" };
const DELIVERY: Step[] = [...COOKING, { status: "ready", label: "Ready for the driver" }, { status: "out_for_delivery", label: "On its way" }, { status: "completed", label: "Delivered" }];

type Props = {
  status: OrderStatus;
  isDelivery: boolean;
  /** When each step was reached. */
  steps?: OrderStep[];
  expected?: Expected | null;
  timeZone: string;
};

/** How far the order has got, since when, and when it should be there. Not shown while waiting for payment or once cancelled: there is no progress to show. */
export function OrderProgress({ status, isDelivery, steps: reached = [], expected, timeZone }: Props) {
  // "Collected" only shows once it is: until then "Ready to collect" is what they wait for.
  const steps = isDelivery ? DELIVERY : status === "completed" ? [...COLLECTION, COLLECTED] : COLLECTION;
  const current = steps.findIndex((s) => s.status === status);
  if (current === -1) return null;
  const done = current === steps.length - 1;
  return (
    <Card>
      <ol aria-label="Order progress" className="flex flex-col gap-2">
        {steps.map(({ status: step, label }, i) => {
          const now = i === current && !done;
          const at = i <= current && reached.find((r) => r.status === step)?.at;
          const around = i === steps.length - 1 && i > current && expected && !expected.late && expected;
          return (
            <li
              key={step}
              aria-current={i === current ? "step" : undefined}
              className={cx("flex items-center gap-4", now ? "-mx-2 rounded-md border border-primary-600 bg-primary-50 p-2" : "py-1")}
            >
              <span
                className={cx(
                  "inline-flex size-8 shrink-0 items-center justify-center rounded-full",
                  i > current ? "border-2 border-border-strong" : done ? "bg-success-700 text-surface" : "bg-primary-600 text-on-primary",
                )}
              >
                {i <= current && <Icon name={now && step === "preparing" ? "pot" : "check"} />}
              </span>
              <span className={cx(i > current ? "text-ink-muted" : "text-ink", i === current && "font-semibold")}>
                {label}
                {i < current && <span className="sr-only"> (done)</span>}
              </span>
              {at && (
                <time dateTime={at} className={cx("ml-auto text-sm tabular-nums", now ? "font-semibold text-ink" : "text-ink-muted")}>
                  {slotTime(at, timeZone)}
                </time>
              )}
              {around && <span className="ml-auto text-right text-sm font-semibold whitespace-nowrap text-ink tabular-nums">around {arrivalTime(around, timeZone)}</span>}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
