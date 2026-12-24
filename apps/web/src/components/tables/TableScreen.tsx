"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { orderStepAction } from "@/app/staff/order-actions";
import { payBillAction, sendRoundAction } from "@/app/staff/table-actions";
import { AllergyFields, CashFields, DishMenu, OrderLines, useOrderPad } from "@/components/till/OrderPad";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChoiceRow } from "@/components/ui/ChoiceRow";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { slotTime } from "@/lib/collection-text";
import { formatPence } from "@/lib/money";
import { canCancel } from "@/lib/order-types";
import type { StorefrontMenu } from "@/lib/storefront-types";
import { knownAllergy, notServed, roundStatus, type BillRound, type PayResult, type RoundResult, type TableBill, type TableDetail, type TableFailure } from "@/lib/tables";
import { cashGiven, type TillPayment } from "@/lib/till";

type Settled = { totalPence: number; method: "cash" | "card" | null; changePence: number | null };

/**
 * One table (ADR 0028). A free one starts with the menu; one with guests starts with their bill, from where
 * dishes are added, served and paid.
 */
export function TableScreen({ detail, menus }: { detail: TableDetail; menus: StorefrontMenu[] }) {
  const { location, table, bill } = detail;
  /** The bill the waiter chose to add to: if it is another one by the time they send, the API refuses. null = a free table. */
  const [ordering, setOrdering] = useState<{ billId: string | null } | null>(bill ? null : { billId: null });
  const [settled, setSettled] = useState<Settled | null>(null);
  const [sent, setSent] = useState("");
  /** The first dishes were sent, and the page with their new bill is on its way. */
  const [waitingForBill, setWaitingForBill] = useState(false);
  if (waitingForBill && bill) setWaitingForBill(false);
  // The bill was settled by a colleague, or since this page was last open: start on the next guests.
  const [cleared, setCleared] = useState(false);
  if (!bill && !ordering && !waitingForBill) {
    setOrdering({ billId: null });
    setCleared(true);
  }

  if (settled) {
    return (
      <Card className="mx-auto flex w-full max-w-lg flex-col items-center gap-4 p-8 text-center text-ink">
        <div role="status" className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">Table {table.label} is free</h2>
          {settled.method && (
            <p className="text-3xl font-bold">
              {formatPence(settled.totalPence)} paid {settled.method === "cash" ? "in cash" : "by card"}
            </p>
          )}
          {settled.changePence !== null && <p className="text-3xl font-bold">Change: {formatPence(settled.changePence)}</p>}
        </div>
        <Link href={`/staff/tables/${location.id}`} className={buttonClass({ size: "lg", fullWidth: true })}>
          All tables
        </Link>
      </Card>
    );
  }
  if (waitingForBill && !bill) return <LoadingState label="Loading the bill…" />;
  if (ordering || !bill) {
    if (menus.length === 0) return <EmptyState title="No menu here yet">An admin can choose which brands this kitchen sells, under Locations.</EmptyState>;
    if (!table.isActive) return <EmptyState title="This table is switched off">An admin can switch it on under Locations.</EmptyState>;
    return (
      <NewRound
        detail={detail}
        menus={menus}
        seenBillId={ordering ? ordering.billId : null}
        cleared={cleared && !bill}
        onBack={() => setOrdering(null)}
        onSent={(reference) => {
          setSent(`Sent to the kitchen: ${reference}.`);
          setWaitingForBill(!bill);
          setOrdering(null);
        }}
      />
    );
  }
  return <Bill key={bill.id} detail={detail} bill={bill} notice={sent} onAdd={() => setOrdering({ billId: bill.id })} onSettled={setSettled} />;
}

function NewRound({
  detail: { location, table, bill },
  menus,
  seenBillId,
  cleared,
  onBack,
  onSent,
}: {
  detail: TableDetail;
  menus: StorefrontMenu[];
  seenBillId: string | null;
  cleared: boolean;
  onBack: () => void;
  onSent: (reference: string) => void;
}) {
  const pad = useOrderPad(menus, knownAllergy(bill));
  const [failure, setFailure] = useState<TableFailure | null>(null);
  const [busy, setBusy] = useState(false);
  /** After "this table has changed" the waiter sees the table as it is now, and sends the order for that. */
  const [billId, setBillId] = useState(seenBillId);
  /** One per order, so pressing the button again after a lost connection can't send it twice. */
  const key = useRef<string | null>(null);
  const ready = pad.lines.length > 0 && !pad.gone;
  const changed = failure?.code === "table_changed";
  const adding = bill !== null;
  // A colleague was first at this free table: nothing typed in yet, so show their bill instead.
  const taken = adding && billId === null && pad.lines.length === 0;
  useEffect(() => {
    if (taken) onBack();
  }, [taken, onBack]);

  async function send(form: FormData) {
    if (!ready) return;
    const target = changed ? (bill?.id ?? null) : billId;
    setBillId(target);
    key.current ??= crypto.randomUUID();
    setBusy(true);
    setFailure(null);
    const result = await sendRoundAction(location.id, table.id, {
      idempotencyKey: key.current,
      billId: target,
      allergies: pad.hasAllergy ? String(form.get("allergies") ?? "").trim() : undefined,
      lines: pad.toSend(),
      expectedTotalPence: pad.total,
    }).catch((): RoundResult => ({ ok: false, code: "network", message: "No connection. Try again: the order can’t be sent twice." }));
    setBusy(false);
    if (result.ok) onSent(result.order.reference);
    else setFailure(result);
  }

  return (
    <>
      <p role="status" className="font-semibold text-ink empty:hidden">
        {cleared && "The last bill is settled. This table is free."}
      </p>
      {adding && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button variant="secondary" onClick={onBack} disabled={busy}>
            Back to the bill
          </Button>
          <p className="font-semibold text-ink">Adding to the bill: {formatPence(bill.totalPence)} so far</p>
        </div>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <DishMenu menus={menus} busy={busy} notice={pad.notice} onAdd={pad.add} />
        <Card id="new-dishes" className="flex scroll-mt-4 flex-col gap-4">
          <h2 className="text-xl font-bold text-ink">New dishes</h2>
          <OrderLines pad={pad} />
          {/* Not a form action: React would empty the fields after a failed try. */}
          <form
            noValidate
            aria-label="New dishes"
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void send(new FormData(event.currentTarget));
            }}
          >
            <AllergyFields pad={pad} error={failure?.fieldErrors?.allergies} />
            <p className="flex justify-between text-2xl font-bold text-ink">
              <span>New dishes</span> <span className="tabular-nums">{formatPence(pad.total)}</span>
            </p>
            {failure && (
              <ErrorState title={failure.message}>
                {changed && bill && (
                  <Button variant="secondary" onClick={onBack}>
                    See the bill
                  </Button>
                )}
                {failure.orderId && (
                  <Link href={`/staff/orders/${failure.orderId}`} className="inline-flex min-h-11 items-center font-semibold underline">
                    Open that order
                  </Link>
                )}
              </ErrorState>
            )}
            <Button type="submit" size="lg" fullWidth loading={busy} loadingLabel="Sending…" disabled={!ready}>
              Send to the kitchen
            </Button>
            <p className="text-sm text-ink-muted">The guests pay at the end.</p>
          </form>
        </Card>
      </div>
      {/* On a phone the order is below a long menu. */}
      {pad.count > 0 && (
        <div className="sticky bottom-0 -mx-4 border-t border-border bg-surface p-3 lg:hidden">
          <a href="#new-dishes" className={buttonClass({ size: "lg", fullWidth: true })}>
            Check and send · {pad.count} · {formatPence(pad.total)}
          </a>
        </div>
      )}
    </>
  );
}

function Bill({ detail: { location, table }, bill, notice, onAdd, onSettled }: { detail: TableDetail; bill: TableBill; notice: string; onAdd: () => void; onSettled: (settled: Settled) => void }) {
  return (
    <>
      <p role="status" className="rounded-md bg-success-50 px-4 py-3 font-semibold text-success-700 empty:hidden">
        {notice}
      </p>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="rounds-heading" className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="rounds-heading" className="text-xl font-bold text-ink">
              Ordered so far
            </h2>
            <Button size="lg" onClick={onAdd}>
              Add dishes
            </Button>
          </div>
          <ol className="flex flex-col gap-3">
            {bill.rounds.map((round) => (
              <li key={round.id}>
                <Round round={round} timeZone={location.timeZone} />
              </li>
            ))}
          </ol>
        </section>
        <PayCard locationId={location.id} tableId={table.id} bill={bill} onSettled={onSettled} />
      </div>
    </>
  );
}

function Round({ round, timeZone }: { round: BillRound; timeZone: string }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const { label, tone } = roundStatus(round.status);
  const cancelled = round.status === "cancelled";

  async function served() {
    setBusy(true);
    setProblem("");
    const result = await orderStepAction(round.id, { step: "complete", refreshPage: true }).catch(() => ({ ok: false as const, message: "No connection. Try again: repeating a step is safe." }));
    setBusy(false);
    if (!result.ok) setProblem(result.message);
  }

  return (
    <Card className="flex flex-col gap-3 text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          {slotTime(round.sentAt, timeZone)} · {round.reference}
          {round.by && <span className="font-normal text-ink-muted"> · {round.by}</span>}
        </h3>
        <Badge tone={tone}>{label}</Badge>
      </div>
      {round.allergies && <p className="break-words rounded-md border-2 border-danger-600 bg-danger-50 px-3 py-2 font-bold text-danger-700">Allergy: {round.allergies}</p>}
      <ul className="flex flex-col gap-2">
        {round.lines.map((l) => (
          <li key={l.id} className="flex justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium">
                {l.quantity} × {l.name}
              </p>
              {l.options.length > 0 && <p className="text-sm">{l.options.join(", ")}</p>}
              {l.note && <p className="break-words text-sm">Note: {l.note}</p>}
            </div>
            <span className={cancelled ? "tabular-nums line-through" : "tabular-nums"}>{formatPence(l.lineTotalPence)}</span>
          </li>
        ))}
      </ul>
      {problem && <ErrorState title={problem} />}
      <div className="flex flex-wrap items-center gap-3">
        {round.status === "ready" && (
          <Button onClick={served} loading={busy} loadingLabel="Saving…" aria-label={`Served ${round.reference}`}>
            Served
          </Button>
        )}
        <Link href={`/staff/orders/${round.id}`} aria-label={`${canCancel(round.status) ? "Details or cancel" : "Details"}, ${round.reference}`} className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline">
          {canCancel(round.status) ? "Details or cancel" : "Details"}
        </Link>
      </div>
    </Card>
  );
}

function PayCard({ locationId, tableId, bill, onSettled }: { locationId: string; tableId: string; bill: TableBill; onSettled: (settled: Settled) => void }) {
  const [method, setMethod] = useState<Exclude<TillPayment, "later">>("cash");
  const [received, setReceived] = useState("");
  const [failure, setFailure] = useState<TableFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const total = bill.totalPence;
  const nothing = total === 0;
  const cash = cashGiven(method === "cash" ? received : "", total);
  const waiting = notServed(bill).length;

  async function pay() {
    if (cash.problem) return;
    setBusy(true);
    setFailure(null);
    const result = await payBillAction(locationId, tableId, bill.id, { method: nothing ? null : method, expectedTotalPence: total }).catch(
      (): PayResult => ({ ok: false, code: "network", message: "No connection. Try again: it can’t be paid twice." }),
    );
    if (result.ok) return onSettled({ ...result.paid, changePence: cash.changePence });
    setBusy(false);
    setFailure(result);
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="flex justify-between gap-3 text-2xl font-bold text-ink">
        <span>To pay</span> <span className="tabular-nums">{formatPence(total)}</span>
      </h2>
      <p className="text-sm text-ink-muted">{nothing ? "Everything was cancelled, so there is nothing to pay." : `Includes VAT of ${formatPence(bill.vatPence)}.`}</p>
      {waiting > 0 && (
        <p className="rounded-md bg-warning-50 px-3 py-2 font-semibold text-warning-800">
          {waiting === 1 ? "One order hasn’t" : `${waiting} orders haven’t`} been served yet.
        </p>
      )}
      <form
        noValidate
        aria-label="Payment"
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void pay();
        }}
      >
        {!nothing && (
          <>
            <fieldset className="grid grid-cols-2 gap-2">
              <legend className="mb-2 font-semibold text-ink">Payment</legend>
              <ChoiceRow type="radio" name="payment" label="Cash" checked={method === "cash"} onChange={() => setMethod("cash")} />
              <ChoiceRow type="radio" name="payment" label="Card" checked={method === "card"} onChange={() => setMethod("card")} />
            </fieldset>
            {method === "cash" && <CashFields total={total} received={received} onChange={setReceived} cash={cash} />}
          </>
        )}
        {failure && <ErrorState title={failure.message} />}
        <Button type="submit" size="lg" fullWidth loading={busy} loadingLabel="Saving…" disabled={cash.problem !== undefined}>
          {nothing ? "Free the table" : `Paid ${formatPence(total)}`}
        </Button>
      </form>
    </Card>
  );
}
