"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { answerCancelAction, delayOrderAction, messageCustomerAction, orderStepAction, undoStepAction, type OrderStep, type OrderStepResult } from "@/app/staff/order-actions";
import { AutoAcceptSwitch } from "@/components/staff/AutoAcceptSwitch";
import { OnlineOrdersSwitch } from "@/components/staff/OnlineOrdersSwitch";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorState } from "@/components/ui/states";
import type { NewMessage } from "@/lib/messages";
import { slotDay, slotTime } from "@/lib/collection-text";
import { packingText } from "@/lib/packing";
import { ALL, NO_STATION, stationTabs, tickets, undoPrep, type Ticket } from "@/lib/kitchen-view";
import { ringNewOrder, ringUnanswered, setKitchenSound, useKitchenSound } from "@/lib/kitchen-sound";
import { DELIVERY_PROBLEMS, originText, statusLabel, type KitchenBoard, type KitchenOrder, type PrepStatus, type Undo } from "@/lib/order-types";
import { alarmDue, isUnanswered, unanswered } from "@/lib/unanswered";
import { useKitchenBoard } from "@/lib/use-kitchen-board";
import { KitchenDialog, OrderMenu } from "./OrderMenu";

type LastTap = { orderId: string; reference: string; did: string; undo: Undo; /** The server's time. */ at: string };
/** What a tap did, and how to take it back. */
function lastTap(order: KitchenOrder, change: OrderStep, at: string): LastTap {
  const did = change.step === "prep" ? (change.to === "ready" ? "ready" : "started") : { accept: "accepted", send_out: "sent out", complete: order.isDelivery ? "delivered" : order.tableLabel ? "served" : "collected" }[change.step];
  return {
    orderId: order.id,
    reference: order.reference,
    did,
    at,
    undo: change.step === "prep" ? undoPrep(order, change.lineIds, change.to) : { step: change.step },
  };
}

/** The API refuses it later than this. */
const BRING_BACK_MINUTES = 15;
/** Enough for a busy hour; older taps can't be undone from here any more. */
const KEEP_TAPS = 100;

/** They asked, and nobody has answered yet (ADR 0041). */
const wantsToCancel = ({ cancelRequest }: KitchenOrder) => cancelRequest?.declined === false;

const PREP_LABEL: Record<PrepStatus, string> = { waiting: "Waiting", preparing: "Cooking", ready: "Ready" };

/** The screen on the kitchen wall: one station's dishes, or all of them. Big targets, no names or addresses. */
export function KitchenDisplay({ initial, station }: { initial: KitchenBoard; station: string }) {
  const { board, offline, signedOut, replace, setLocation } = useKitchenBoard(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** Said to screen readers. */
  const [said, setSaid] = useState("");
  /** The last tap on each order at this screen, to take back from its menu. */
  const [taps, setTaps] = useState<LastTap[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  /** The open order's window shows the customer's question, not the menu. */
  const [answering, setAnswering] = useState(false);
  const [showHanded, setShowHanded] = useState(false);
  const sound = useKitchenSound();
  const { location, now } = board;
  const tabs = stationTabs(board);
  const view = tickets(board.orders, station);
  const empty = Object.values(view).every((list) => list.length === 0);
  const menuOrder = board.orders.find((o) => o.id === open);
  /** Gone from the screen, but a wrong tap can still be taken back. */
  const since = new Date(Date.parse(now) - BRING_BACK_MINUTES * 60_000).toISOString();
  const handed = taps.filter((t) => t.undo.step === "complete" && t.at > since && !board.orders.some((o) => o.id === t.orderId)).reverse();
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

  // And when a customer asks to cancel: every minute counts, they may be cooking it.
  const asked = useRef<Set<string> | null>(null);
  useEffect(() => {
    const before = asked.current;
    const now = board.orders.filter(wantsToCancel).map((o) => o.id);
    asked.current = new Set([...(before ?? []), ...now]);
    if (before && now.some((id) => !before.has(id))) ringNewOrder();
  }, [board]);

  // On every station's screen: nobody may be at the one it belongs to.
  const waiting = unanswered(board);
  const sounded = useRef(new Map<string, number>());
  useEffect(() => {
    if (alarmDue(board, sounded.current)) ringUnanswered();
  }, [board]);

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
    if (!result.ok) return;
    const tap = lastTap(order, change, now);
    setTaps((all) => [...all.filter((t) => t.orderId !== order.id), tap].slice(-KEEP_TAPS));
    setSaid(`Order ${tap.reference}: ${tap.did}`);
  }
  async function takeBack({ orderId, reference, did, undo }: LastTap) {
    setOpen(null);
    setShowHanded(false);
    const result = await send(orderId, () => undoStepAction(orderId, undo));
    if (result.ok) setSaid(`Order ${reference}: “${did}” undone`);
    if (result.ok || result.refused) setTaps((all) => all.filter((t) => t.orderId !== orderId)); // after a lost connection it stays, to try again
  }
  async function delay({ id, reference }: KitchenOrder, minutes: number) {
    setOpen(null);
    const result = await send(id, () => delayOrderAction(id, minutes));
    if (result.ok) setSaid(`Order ${reference}: ready at ${slotTime(result.order.collectionAt, location.timeZone)}`);
  }
  async function answer({ id, reference }: KitchenOrder, yes: boolean) {
    setOpen(null);
    const result = await send(id, () => answerCancelAction(id, yes));
    if (result.ok) setSaid(`Order ${reference}: ${yes ? "cancelled" : "not cancelled"}`);
  }
  async function write(orderId: string, message: NewMessage): Promise<string | null> {
    const result = await messageCustomerAction(orderId, message);
    if (result.ok) replace(result.order);
    return result.ok ? null : result.message;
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
                onMenu={(question) => {
                  setAnswering(question);
                  setOpen(ticket.order.id);
                }}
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
        {handed.length > 0 && (
          <Button size="lg" variant="secondary" className="shrink-0" disabled={signedOut} onClick={() => setShowHanded(true)}>
            Handed over ({handed.length})
          </Button>
        )}
        <Button size="lg" variant="secondary" className="ml-auto shrink-0" onClick={() => setKitchenSound(sound !== "on")}>
          {sound === "on" ? "Sound: on" : sound === "off" ? "Sound: off" : "Start the sound"}
        </Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <OnlineOrdersSwitch locationId={location.id} timeZone={location.timeZone} off={location.ordersOff} disabled={signedOut} onChanged={(ordersOff) => setLocation({ ordersOff })} wait={location.wait} onWait={(wait) => setLocation({ wait })} />
        <AutoAcceptSwitch locationId={location.id} on={location.autoAccept} disabled={signedOut} onChanged={(autoAccept) => setLocation({ autoAccept })} />
      </div>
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
        {waiting.length > 0 && !signedOut && (
          <ErrorState title={`Nobody has accepted: ${waiting.map((o) => o.reference).join(", ")}`}>
            Accept {waiting.length === 1 ? "it" : "them"}, or cancel with the three dots.
            {station !== ALL && (
              <>
                {" "}
                <Link href={`/staff/kitchen/${location.id}`} className="font-semibold underline">
                  See all orders
                </Link>
              </>
            )}
          </ErrorState>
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

      <p role="status" className="sr-only">
        {said}
      </p>
      {menuOrder && !signedOut && (
        <OrderMenu
          key={menuOrder.id}
          order={menuOrder}
          answering={answering}
          timeZone={location.timeZone}
          undoes={taps.find((t) => t.orderId === menuOrder.id)?.did ?? null}
          disabled={busy !== null}
          onUndo={() => {
            const tap = taps.find((t) => t.orderId === menuOrder.id);
            if (tap) void takeBack(tap);
          }}
          now={now}
          onDelay={(minutes) => void delay(menuOrder, minutes)}
          onAnswer={(yes) => void answer(menuOrder, yes)}
          onMessage={(message) => write(menuOrder.id, message)}
          onClose={() => setOpen(null)}
        />
      )}
      {showHanded && handed.length > 0 && !signedOut && (
        <KitchenDialog title="Handed over" onClose={() => setShowHanded(false)}>
          <p className="text-ink-muted">Tapped by mistake? You can bring an order back for {BRING_BACK_MINUTES} minutes.</p>
          <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
            {handed.map((tap) => (
              <li key={tap.orderId} className="flex items-center justify-between gap-3">
                <span className="text-lg text-ink">
                  <span className="font-bold tracking-wider">{tap.reference}</span> · {tap.did}
                </span>
                <Button size="lg" variant="secondary" disabled={busy !== null} aria-label={`Bring back order ${tap.reference}`} onClick={() => void takeBack(tap)}>
                  Bring back
                </Button>
              </li>
            ))}
          </ul>
        </KitchenDialog>
      )}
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
  onMenu,
}: {
  ticket: Ticket;
  now: string;
  timeZone: string;
  busy: boolean;
  disabled: boolean;
  onStep: (change: OrderStep) => void;
  onMenu: (question: boolean) => void;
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
    <article aria-label={`Order ${order.reference}`} className={cx("flex h-full flex-col gap-3 rounded-lg border-2 bg-surface p-4", late || isUnanswered(order, now) ? "border-danger-600" : "border-border")}>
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
        <div className="flex shrink-0 items-center gap-2">
          {isUnanswered(order, now) ? <Badge tone="danger">Not accepted</Badge> : late ? <Badge tone="danger">Late</Badge> : <Badge tone={status.tone}>{status.label}</Badge>}
          {/* In the corner, far from the big button below. */}
          <button type="button" aria-haspopup="dialog" aria-label={`More for order ${order.reference}: undo, message or cancel`} disabled={disabled} onClick={() => onMenu(false)} className="-mr-2 -mt-2 inline-flex size-12 items-center justify-center rounded-md border border-border-strong bg-surface text-ink hover:bg-canvas disabled:opacity-60">
            <Icon name="more" className="size-7 stroke-[4]" />
          </button>
        </div>
      </header>
      {wantsToCancel(order) && (
        <div className="flex flex-col gap-2 rounded-md border-2 border-warning-800 bg-warning-50 p-3">
          <p className="break-words text-lg font-bold text-warning-800">Customer wants to cancel: “{order.cancelRequest?.reason}”</p>
          <Button size="lg" variant="secondary" fullWidth disabled={disabled} aria-label={`Answer: order ${order.reference}`} onClick={() => onMenu(true)}>
            Answer
          </Button>
        </div>
      )}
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
          <p className="font-semibold text-ink">Can the kitchen make this safely? If not, cancel it with the three dots above.</p>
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
    </article>
  );
}
