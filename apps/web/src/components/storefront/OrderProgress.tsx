import { Card } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon";
import type { OrderStatus } from "@/lib/storefront-types";

type Step = { status: OrderStatus; label: string };
const COOKING: Step[] = [
  { status: "placed", label: "Order placed" },
  { status: "accepted", label: "Order accepted" },
  { status: "preparing", label: "Being prepared" },
];
const COLLECTION: Step[] = [...COOKING, { status: "ready", label: "Ready to collect" }];
const DELIVERY: Step[] = [...COOKING, { status: "ready", label: "Ready for the driver" }, { status: "out_for_delivery", label: "On its way" }];

/** How far the order has got. Not shown while waiting for payment or once cancelled: there is no progress to show. */
export function OrderProgress({ status, isDelivery }: { status: OrderStatus; isDelivery: boolean }) {
  const steps = isDelivery ? DELIVERY : COLLECTION;
  const current = status === "completed" ? steps.length : steps.findIndex((s) => s.status === status);
  if (current === -1) return null;
  const done = current >= steps.length - 1;
  return (
    <Card>
      <ol aria-label="Order progress" className="flex flex-col gap-2">
        {steps.map(({ status: step, label }, i) => {
          const now = i === current && !done;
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
              {now && <span className="ml-auto text-sm font-semibold text-primary-700">Now</span>}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
