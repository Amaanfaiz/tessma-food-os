"use client";

import Link from "next/link";
import { useState } from "react";
import { driverMessageAction, driverStepAction } from "@/app/staff/driver-actions";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChoiceRow } from "@/components/ui/ChoiceRow";
import { Messages } from "@/components/ui/Messages";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { arrivalTime, slotDay } from "@/lib/collection-text";
import { mapsLink, phoneLink, type DriverBoard, type DriverStep, type MyDelivery, type ReturnReason, type WaitingDelivery } from "@/lib/driver";
import { DELIVERY_PROBLEMS } from "@/lib/order-types";
import { DRIVER_REPLIES, type NewMessage } from "@/lib/messages";
import { useDriverBoard } from "@/lib/use-driver-board";

const RETURN_REASONS: Record<ReturnReason, string> = { ...DELIVERY_PROBLEMS, mistake: "I took it by mistake" };

/** The driver's phone: what they have with them first, then what they can take. Big targets, one column. */
export function DriverDeliveries({ initial }: { initial: DriverBoard }) {
  const { board, offline, signedOut, replace } = useDriverBoard(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState("");

  if (signedOut) {
    return (
      <ErrorState title="You’ve been signed out">
        <Link href="/staff/sign-in" className="font-semibold underline">
          Sign in again
        </Link>{" "}
        to see your deliveries.
      </ErrorState>
    );
  }

  async function step({ id, reference }: { id: string; reference: string }, change: DriverStep) {
    setBusy(id);
    setProblem(null);
    setDone("");
    const result = await driverStepAction(id, change).catch(() => ({ ok: false as const, message: "No connection. Try again: repeating a step is safe." }));
    if (result.ok) {
      replace(result.board);
      setDone(`Order ${reference}: ${{ take: "you have it", delivered: "delivered", return: "take it back to the kitchen" }[change.step]}.`);
    } else setProblem(`Order ${reference}: ${result.message}`);
    setBusy(null);
  }

  async function write(id: string, message: NewMessage) {
    const result = await driverMessageAction(id, message);
    if (result.ok) replace(result.board);
    return result.ok ? null : result.message;
  }

  const { mine, waiting, cancelled, now } = board;
  return (
    <div className="flex w-full max-w-xl flex-col gap-6">
      {/* Stays in view while scrolling. */}
      <div className="sticky top-2 z-10 flex flex-col gap-2 empty:hidden">
        {offline && <ErrorState title="No connection">You can still see your deliveries. Trying again…</ErrorState>}
        {problem && <ErrorState title={problem} />}
        {cancelled.length > 0 && (
          <ErrorState title={`Cancelled: ${cancelled.map((o) => o.reference).join(", ")}`}>Don’t deliver it. Take the food back to the kitchen.</ErrorState>
        )}
      </div>
      <p role="status" className={done ? "rounded-md bg-success-50 px-4 py-3 font-semibold text-success-700" : "sr-only"}>
        {done}
      </p>

      <section aria-label="With you" className="flex flex-col gap-3">
        <h2 className="text-xl font-bold text-ink">With you ({mine.length})</h2>
        {mine.length === 0 && <EmptyState title="You have no deliveries">Take one below when you’re at the kitchen.</EmptyState>}
        <ul className="flex flex-col gap-4">
          {mine.map((o) => (
            <li key={o.id}>
              <Mine order={o} now={now} busy={busy === o.id} disabled={busy !== null} onStep={(change) => step(o, change)} onSend={(message) => write(o.id, message)} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Ready to take" className="flex flex-col gap-3">
        <h2 className="text-xl font-bold text-ink">Ready to take ({waiting.length})</h2>
        {waiting.length === 0 && <EmptyState title="Nothing to deliver right now">Cooked orders appear here by themselves.</EmptyState>}
        <ul className="flex flex-col gap-4">
          {waiting.map((o) => (
            <li key={o.id}>
              <Card role="article" aria-label={`Order ${o.reference}`} className="flex flex-col gap-3">
                <Heading order={o} now={now} />
                <p className="text-ink">
                  {o.area} · {o.itemCount} {o.itemCount === 1 ? "item" : "items"} · from {o.locationName}
                </p>
                <Button size="lg" fullWidth loading={busy === o.id} loadingLabel="Taking…" disabled={busy !== null} aria-label={`Take it: order ${o.reference}`} onClick={() => step(o, { step: "take" })}>
                  Take it
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Heading({ order: { reference, arrival, timeZone }, now, unanswered = false }: { order: MyDelivery | WaitingDelivery; now: string; unanswered?: boolean }) {
  const day = slotDay(arrival.from, timeZone);
  return (
    <div className="flex items-start justify-between gap-2">
      <div>
        <h3 className="text-2xl font-bold tracking-wider text-ink">{reference}</h3>
        <p className="text-lg font-semibold text-ink">
          Arrive {arrivalTime(arrival, timeZone)}
          {day !== slotDay(now, timeZone) && <span className="font-normal"> {day}</span>}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        {unanswered && <Badge tone="info">New message</Badge>}
        {arrival.until < now && <Badge tone="danger">Late</Badge>}
      </div>
    </div>
  );
}

type MineProps = {
  order: MyDelivery;
  now: string;
  busy: boolean;
  disabled: boolean;
  onStep: (change: DriverStep) => void;
  onSend: (message: NewMessage) => Promise<string | null>;
};

function Mine({ order, now, busy, disabled, onStep, onSend }: MineProps) {
  const [asking, setAsking] = useState<"delivered" | "return" | null>(null);
  const [reason, setReason] = useState<ReturnReason | null>(null);
  const { reference, address, customerName, customerPhone, messages } = order;
  const link = buttonClass({ variant: "secondary", size: "lg", fullWidth: true });
  const back = (label: string) => (
    <Button size="lg" fullWidth variant="secondary" disabled={disabled} onClick={() => setAsking(null)}>
      {label}
    </Button>
  );
  return (
    <Card role="article" aria-label={`Order ${reference}`} className="flex flex-col gap-4">
      <Heading order={order} now={now} unanswered={messages.at(-1)?.from === "customer"} />
      <div className="text-lg text-ink">
        <p className="font-semibold">{customerName}</p>
        <address className="not-italic">
          {address.line1}
          {address.line2 && <span className="block">{address.line2}</span>}
          <span className="block">
            {address.city}, <span className="whitespace-nowrap">{address.postcode}</span>
          </span>
        </address>
      </div>
      {order.note && <p className="break-words rounded-md bg-warning-50 px-4 py-3 text-lg font-semibold text-warning-800">Note: {order.note}</p>}
      <div className="grid grid-cols-2 gap-3">
        <a href={mapsLink(address)} target="_blank" rel="noreferrer" className={link}>
          Open map<span className="sr-only"> for order {reference}, in a new window</span>
        </a>
        <a href={phoneLink(customerPhone)} className={link}>
          Call<span className="sr-only"> {customerName}</span>
        </a>
      </div>
      {/* Opens by itself with the first message. */}
      <details open={messages.length > 0}>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-primary-700 underline">
          Messages ({messages.length})
        </summary>
        <Messages
          messages={messages}
          me="driver"
          otherName={customerName}
          label={`Messages with ${customerName}`}
          hint="Write when you’ve stopped, not while driving. A manager can read it if something goes wrong."
          timeZone={order.timeZone}
          replies={DRIVER_REPLIES}
          onSend={onSend}
        />
      </details>
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-primary-700 underline">
          What’s in it ({order.itemCount})
        </summary>
        <ul className="flex flex-col gap-1 text-ink">
          {order.lines.map((l, i) => (
            <li key={i}>
              {l.quantity} × {l.name}
              {l.options.length > 0 && <span className="text-ink-muted"> ({l.options.join(", ")})</span>}
            </li>
          ))}
        </ul>
      </details>

      {asking === null && (
        <div className="flex flex-col gap-3">
          <Button size="lg" fullWidth disabled={disabled} aria-label={`Delivered: order ${reference}`} onClick={() => setAsking("delivered")}>
            Delivered
          </Button>
          <Button size="lg" fullWidth variant="ghost" disabled={disabled} aria-label={`Couldn’t deliver: order ${reference}`} onClick={() => setAsking("return")}>
            Couldn’t deliver…
          </Button>
        </div>
      )}
      {/* Asks once more, because the address is gone afterwards. */}
      {asking === "delivered" && (
        <div role="group" aria-label="Did they get it?" className="flex flex-col gap-3">
          <p className="font-semibold text-ink">Did {customerName} get it?</p>
          <Button size="lg" fullWidth autoFocus loading={busy} loadingLabel="Saving…" disabled={disabled} onClick={() => onStep({ step: "delivered" })}>
            Yes, delivered
          </Button>
          {back("Not yet")}
        </div>
      )}
      {asking === "return" && (
        <div className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-2">
            <legend className="pb-2 font-semibold text-ink">What happened?</legend>
            {(Object.entries(RETURN_REASONS) as [ReturnReason, string][]).map(([value, label], i) => (
              <ChoiceRow key={value} type="radio" name={`reason-${order.id}`} value={value} label={label} checked={reason === value} onChange={() => setReason(value)} autoFocus={i === 0} />
            ))}
          </fieldset>
          <p className="text-ink">Take the food back. The kitchen decides what happens next.</p>
          <Button size="lg" fullWidth loading={busy} loadingLabel="Saving…" disabled={disabled || !reason} onClick={() => reason && onStep({ step: "return", reason })}>
            Give it back to the kitchen
          </Button>
          {back("Keep it")}
        </div>
      )}
    </Card>
  );
}
