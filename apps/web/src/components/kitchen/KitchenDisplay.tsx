"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { orderStepAction, undoStepAction, type OrderStep, type OrderStepResult } from "@/app/staff/order-actions";
import { AutoAcceptSwitch } from "@/components/staff/AutoAcceptSwitch";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { slotDay, slotTime } from "@/lib/collection-text";
import { packingText } from "@/lib/packing";
import { ALL, NO_STATION, stationTabs, tickets, undoPrep, type Ticket } from "@/lib/kitchen-view";
import { ringNewOrder, setKitchenSound, useKitchenSound } from "@/lib/kitchen-sound";
import { DELIVERY_PROBLEMS, originText, statusLabel, type KitchenBoard, type KitchenOrder, type PrepStatus, type Undo } from "@/lib/order-types";
import { useKitchenBoard } from "@/lib/use-kitchen-board";

type LastTap = { orderId: string; text: string; undo: Undo };
/** What a tap did, and how to take it back. */
function lastTap(order: KitchenOrder, change: OrderStep): LastTap {
  const did = change.step === "prep" ? (change.to === "ready" ? "ready" : "started") : { accept: "accepted", send_out: "sent out", complete: order.isDelivery ? "delivered" : order.tableLabel ? "served" : "collected" }[change.step];
  return {
    orderId: order.id,
    text: `Order ${order.reference}: ${did}`,
    undo: change.step === "prep" ? undoPrep(order, change.lineIds, change.to) : { step: change.step },
  };
}

const PREP_LABEL: Record<PrepStatus, string> = { waiting: "Waiting", preparing: "Cooking", ready: "Ready" };

/** The screen on the kitchen wall: one station's dishes, or all of them. Big targets, no names or addresses. */
export function KitchenDisplay({ initial, station }: { initial: KitchenBoard; station: string }) {
  const { board, offline, signedOut, replace, setAutoAccept } = useKitchenBoard(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [last, setLast] = useState<LastTap | null>(null);
  const sound = useKitchenSound();
  const { location, now } = board;
  const tabs = stationTabs(board);
  const view = tickets(board.orders, station);
  const empty = Object.values(view).every((list) => list.length === 0);
  const unassigned = tabs.find((t) => t.key === NO_STATION);

  // Rings for orders this screen hasn't had before, if there is something in them for this station.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = new Set([...(before ?? []), ...board.orders.map((o) => o.id)]);
    // One that was accepted automatically never shows as new, but the kitchen must hear it all the same.
    const { fresh, cooking } = tickets(board.orders, station);
    if (before && [...fresh, ...cooking].some((t) => t.order.status !== "preparing" && !before.has(t.order.id))) ringNewOrder();
  }, [board, station]);

  async function send(orderId: string, ask: () => Promise<OrderStepResult>): Promise<OrderStepResult> {
    setBusy(orderId);
    setProblem(null);
    const result = await ask().catch(() => ({ ok: false as const, message: "No connection. Try again: repeating a step is safe." }));
    if (result.ok) replace(result.order);
    else setProblem(result.message);
    setBusy(null);
    return result;
  }
  async function step(order: KitchenOrder, change: OrderStep) {
    const result = await send(order.id, () => orderStepAction(order.id, change));
    if (result.ok) setLast(lastTap(order, change));
  }
  async function takeBack({ orderId, undo }: LastTap) {
    const result = await send(orderId, () => undoStepAction(orderId, undo));
    if (result.ok || result.refused) setLast(null); // after a lost connection it stays, to try again
  }

  const section = (title: string, list: Ticket[]) =>
    list.length > 0 && (
      <section aria-label={title} className="flex flex-col gap-3">
        <h2 className="text-xl font-bold text-ink">
          {title} ({list.length})
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((ticket) => (
            <li key={ticket.order.id}>
              <TicketCard
                ticket={ticket}
                now={now}
                timeZone={location.timeZone}
                busy={busy === ticket.order.id}
                disabled={busy !== null || signedOut}
                onStep={(change) => step(ticket.order, change)}
              />
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <div className="flex flex-col gap-6">
      {/* One row of fixed height: the message going away must not move the orders under someone's finger. */}
      <div className="flex min-h-12 items-center justify-between gap-3">
        <p className={cx("text-ink", sound === "blocked" ? "text-sm font-semibold" : "sr-only")} role="status">
          {sound === "blocked" && "Sound paused. Tap anywhere."}
        </p>
        <Button size="lg" variant="secondary" className="ml-auto shrink-0" onClick={() => setKitchenSound(sound !== "on")}>
          {sound === "on" ? "Sound: on" : sound === "off" ? "Sound: off" : "Start the sound"}
        </Button>
      </div>
      <AutoAcceptSwitch locationId={location.id} on={location.autoAccept} disabled={signedOut} onChanged={setAutoAccept} />
      <nav aria-label="Stations">
        <ul className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <li key={t.key}>
              <Link
                href={t.key === ALL ? `/staff/kitchen/${location.id}` : `/staff/kitchen/${location.id}?station=${t.key}`}
                aria-current={t.key === station ? "page" : undefined}
                className={cx(
                  "inline-flex min-h-12 items-center gap-2 rounded-md border px-4 text-lg font-semibold",
                  t.key === station ? "border-primary-600 bg-primary-600 text-on-primary" : "border-border-strong bg-surface text-ink hover:bg-canvas",
                )}
              >
                {t.name} <span className="tabular-nums">({t.count})</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <p role="status" className="sr-only">
        {view.fresh.length === 0 ? "No new orders" : `${view.fresh.length} new ${view.fresh.length === 1 ? "order" : "orders"}`}
      </p>
      {/* Stays in view while scrolling: staff must notice that the orders are no longer fresh. */}
      <div className="sticky top-2 z-10 flex flex-col gap-2 empty:hidden">
        {signedOut ? (
          <ErrorState title="You’ve been signed out">
            These orders are no longer updating.{" "}
            <Link href="/staff/sign-in" className="font-semibold underline">
              Sign in again
            </Link>
          </ErrorState>
        ) : (
          offline && <ErrorState title="No connection">Showing orders from {slotTime(now, location.timeZone)}. Trying again…</ErrorState>
        )}
        {problem && <ErrorState title={problem} />}
        {board.cancelled.length > 0 && (
          <ErrorState title={`Cancelled, stop cooking: ${board.cancelled.map((o) => o.reference).join(", ")}`} />
        )}
      </div>
      {unassigned && station !== ALL && station !== NO_STATION && (
        <p className="rounded-md bg-warning-50 px-4 py-3 font-semibold text-warning-800">
          Some dishes have no station.{" "}
          <Link href={`/staff/kitchen/${location.id}?station=${NO_STATION}`} className="underline">
            See them
          </Link>
        </p>
      )}

      {empty && <EmptyState title="Nothing to cook right now">New orders appear here by themselves.</EmptyState>}
      {section("New", view.fresh)}
      {section("Cooking", view.cooking)}
      {section("Ready to hand over", view.collect)}
      {section("Ready for the driver", view.send)}
      {section("Out for delivery", view.out)}

      {/* At the bottom, so it never moves the orders under someone's finger. Always there, so changes are announced. */}
      <div role="status" className="sticky bottom-2 z-10">
        {last && !signedOut && !board.cancelled.some((o) => o.id === last.orderId) && (
          <div className="flex items-center justify-between gap-3 rounded-md border border-border-strong bg-surface py-2 pl-4 pr-2 shadow-raised">
            <p className="text-lg font-semibold text-ink">{last.text}</p>
            <Button size="lg" variant="secondary" loading={busy === last.orderId} loadingLabel="Saving…" disabled={busy !== null} aria-label={`Undo. ${last.text}`} onClick={() => takeBack(last)}>
              Undo
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function TicketCard({
  ticket: { order, lines },
  now,
  timeZone,
  busy,
  disabled,
  onStep,
}: {
  ticket: Ticket;
  now: string;
  timeZone: string;
  busy: boolean;
  disabled: boolean;
  onStep: (change: OrderStep) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const day = slotDay(order.collectionAt, timeZone);
  const status = statusLabel(order.status, order.isDelivery);
  const origin = originText(order);
  const late = order.collectionAt < now && order.status !== "ready" && order.status !== "out_for_delivery"; // both ISO UTC, so text order is time order
  const ids = (...states: PrepStatus[]) => lines.filter((l) => states.includes(l.prepStatus)).map((l) => l.id);
  const button = (label: string, change: OrderStep, variant: "primary" | "secondary" = "primary") => (
    <Button size="lg" fullWidth variant={variant} loading={busy} loadingLabel="Saving…" disabled={disabled} aria-label={`${label}: order ${order.reference}`} onClick={() => onStep(change)}>
      {label}
    </Button>
  );
  return (
    <article aria-label={`Order ${order.reference}`} className={cx("flex h-full flex-col gap-3 rounded-lg border-2 bg-surface p-4", late ? "border-danger-600" : "border-border")}>
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="text-2xl font-bold tracking-wider text-ink">{order.reference}</p>
          <p className="text-lg font-semibold text-ink">
            {slotTime(order.collectionAt, timeZone)}
            {day !== slotDay(now, timeZone) && <span className="font-normal"> {day}</span>}
            {order.isDelivery && " · Delivery"}
            {origin && ` · ${origin}`}
          </p>
        </div>
        {late ? <Badge tone="danger">Late</Badge> : <Badge tone={status.tone}>{status.label}</Badge>}
      </header>
      {/* On every station's screen, until it is handed over. */}
      {order.allergies && (
        <p className="break-words rounded-md border-2 border-danger-600 bg-danger-50 px-3 py-2 text-lg font-bold text-danger-700">Allergy: {order.allergies}</p>
      )}
      <ul className="flex flex-1 flex-col gap-2">
        {lines.map((line) => (
          <li key={line.id} className="flex justify-between gap-3 border-t border-border pt-2">
            <div>
              <p className={cx("text-lg font-semibold text-ink", line.prepStatus === "ready" && "line-through")}>
                {line.quantity} × {line.name}
              </p>
              {line.options.length > 0 && <p className="font-medium text-ink">{line.options.join(", ")}</p>}
              {line.note && <p className="break-words rounded-sm bg-warning-50 px-2 py-1 font-semibold text-warning-800">Note: {line.note}</p>}
              <p className="text-sm text-ink-muted">{line.brandName}</p>
            </div>
            <span className="text-sm text-ink-muted">{PREP_LABEL[line.prepStatus]}</span>
          </li>
        ))}
      </ul>
      {order.deliveryProblem && (
        <p className="rounded-md bg-warning-50 px-3 py-2 font-semibold text-warning-800">Brought back: {DELIVERY_PROBLEMS[order.deliveryProblem]}</p>
      )}
      {packingText(order) && <p className="rounded-md bg-canvas px-3 py-2 text-lg font-semibold text-ink">Pack: {packingText(order)}</p>}
      {order.driverName && <p className="text-lg text-ink">Driver: {order.driverName}</p>}
      {order.status === "placed" && !order.allergies && button("Accept", { step: "accept" })}
      {order.status === "placed" && order.allergies && !confirming && (
        <Button size="lg" fullWidth disabled={disabled} aria-label={`Accept: order ${order.reference}, has an allergy`} onClick={() => setConfirming(true)}>
          Accept…
        </Button>
      )}
      {order.status === "placed" && order.allergies && confirming && (
        <div role="group" aria-label={`Allergy on order ${order.reference}`} className="flex flex-col gap-2">
          <p className="font-semibold text-ink">Can the kitchen make this safely? If not, open the details and cancel it.</p>
          {button("Allergy read, accept", { step: "accept", allergiesRead: true })}
          <Button size="lg" fullWidth variant="secondary" disabled={disabled} onClick={() => setConfirming(false)}>
            Back
          </Button>
        </div>
      )}
      {(order.status === "accepted" || order.status === "preparing") && (
        <div className="flex flex-col gap-2">
          {ids("waiting").length > 0 && button("Start", { step: "prep", lineIds: ids("waiting"), to: "preparing" }, "secondary")}
          {ids("waiting", "preparing").length > 0 && button("Ready", { step: "prep", lineIds: ids("waiting", "preparing"), to: "ready" })}
        </div>
      )}
      {order.status === "ready" && (order.isDelivery ? button("Sent out", { step: "send_out" }) : !order.unpaid && button(order.tableLabel ? "Served" : "Collected", { step: "complete" }))}
      {order.unpaid && order.status !== "ready" && <p className="font-semibold text-ink">To pay at pickup</p>}
      {order.unpaid && order.status === "ready" && (
        <Link href={`/staff/orders/${order.id}`} className={buttonClass({ size: "lg", fullWidth: true })}>
          Take the payment<span className="sr-only">: order {order.reference}</span>
        </Link>
      )}
      {order.status === "out_for_delivery" && button("Delivered", { step: "complete" })}
      <Link href={`/staff/orders/${order.id}`} className="inline-flex min-h-11 items-center self-center font-semibold text-ink underline">
        Details or cancel<span className="sr-only">: order {order.reference}</span>
      </Link>
    </article>
  );
}
