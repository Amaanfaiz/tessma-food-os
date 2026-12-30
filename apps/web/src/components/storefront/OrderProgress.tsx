import { cx } from "@/components/ui/cx";
import { arrivalTime, slotDay, slotTime } from "@/lib/collection-text";
import type { Expected, OrderStatus, OrderStep } from "@/lib/storefront-types";

type Step = { status: OrderStatus; label: string; short: string };
const PLACED: Step = { status: "placed", label: "Order placed", short: "Placed" };
const ACCEPTED: Step = { status: "accepted", label: "Order accepted", short: "Accepted" };
const COOKING: Step = { status: "preparing", label: "Being prepared", short: "Cooking" };
const COLLECTION: Step[] = [PLACED, ACCEPTED, COOKING, { status: "ready", label: "Ready to collect", short: "Ready" }];
const COLLECTED: Step = { status: "completed", label: "Collected", short: "Collected" };
const DELIVERY: Step[] = [
  PLACED,
  ACCEPTED,
  COOKING,
  { status: "ready", label: "Ready for the driver", short: "Ready" },
  { status: "out_for_delivery", label: "On its way", short: "On its way" },
  { status: "completed", label: "Delivered", short: "Delivered" },
];

type Props = {
  status: OrderStatus;
  isDelivery: boolean;
  /** When each step was reached. */
  steps: OrderStep[];
  timeZone: string;
};

/** Where the order is: its steps, and which one it is at. -1 while waiting for payment or once cancelled. */
function way(status: OrderStatus, isDelivery: boolean) {
  // "Collected" only counts once it is: until then "Ready to collect" is what they wait for.
  const all = isDelivery ? DELIVERY : status === "completed" ? [...COLLECTION, COLLECTED] : COLLECTION;
  return { all, current: all.findIndex((s) => s.status === status) };
}

/** What a hungry customer wants to know first (ADR 0034). Once that time has passed the page says it is late instead. */
export function ExpectedTime({ expected, isDelivery, steps, timeZone }: Pick<Props, "isDelivery" | "steps" | "timeZone"> & { expected: Expected }) {
  // For another day than its last step: say which, or "around 18:30" sounds like today.
  const last = steps.at(-1)?.at;
  const day = slotDay(expected.from, timeZone);
  const weekday = last && slotDay(last, timeZone) !== day ? ` ${day.split(" ")[0]}` : "";
  return (
    <p className="flex flex-col">
      <span className="font-semibold text-ink-muted">
        {isDelivery ? "With you" : "Ready"}
        {weekday} around{" "}
      </span>
      <span className={cx("font-heading leading-tight font-bold text-ink", isDelivery ? "text-4xl" : "text-5xl")}>{arrivalTime(expected, timeZone)}</span>
    </p>
  );
}

/** How far the order has got, as a bar. Screen readers get the steps as a list, with their times. */
export function ProgressBar({ status, isDelivery, steps, timeZone }: Props) {
  const { all, current } = way(status, isDelivery);
  if (current === -1) return null;
  return (
    <ol aria-label="Order progress" className="flex gap-1.5">
      {all.map(({ status: step, label }, i) => {
        const at = i <= current && steps.find((s) => s.status === step)?.at;
        return (
          <li
            key={step}
            aria-current={i === current ? "step" : undefined}
            className={cx("h-2 flex-1 rounded-full", i > current ? "bg-border" : "bg-primary-600 group-data-ready/order:bg-success-700")}
          >
            <span className="sr-only">
              {label}
              {i < current && " (done)"}
              {at && ` ${slotTime(at, timeZone)}`}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** "Placed 18:02 · Accepted 18:04": the steps before this one. The bar's list has them for screen readers. */
export function EarlierSteps({ status, isDelivery, steps, timeZone }: Props) {
  const { all, current } = way(status, isDelivery);
  const earlier = all.slice(0, Math.max(current, 0)).flatMap(({ status: step, short }) => {
    const at = steps.find((s) => s.status === step)?.at;
    return at ? [`${short} ${slotTime(at, timeZone)}`] : [];
  });
  if (earlier.length === 0) return null;
  return (
    <p aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-4 text-sm text-ink-muted tabular-nums">
      {earlier.map((text) => (
        <span key={text}>{text}</span>
      ))}
    </p>
  );
}
