"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { placeTillOrderAction } from "@/app/staff/till-actions";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChoiceRow } from "@/components/ui/ChoiceRow";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { TextField } from "@/components/ui/TextField";
import { formatPence } from "@/lib/money";
import type { StorefrontMenu } from "@/lib/storefront-types";
import { cashGiven, type TillKind, type TillPayment, type TillReceipt, type TillResult } from "@/lib/till";
import { AllergyFields, CashFields, DishMenu, OrderLines, useOrderPad } from "./OrderPad";

const KINDS: { key: TillKind; label: string }[] = [
  { key: "eat_in", label: "Eat in" },
  { key: "takeaway", label: "Takeaway" },
  { key: "phone", label: "Phone" },
];
type Sent = TillReceipt & { changePence: number | null; toPay: boolean };

/** Staff take an order: dishes of every brand on one side, the order and its payment on the other (ADR 0022). */
export function TillScreen({ locationId, menus }: { locationId: string; menus: StorefrontMenu[] }) {
  const [sent, setSent] = useState<Sent | null>(null);
  const [round, setRound] = useState(0);
  const startNew = () => {
    setSent(null);
    setRound(round + 1);
  };
  if (menus.length === 0) return <EmptyState title="No menu here yet">An admin can choose which brands this kitchen sells, under Locations.</EmptyState>;
  if (sent) {
    return (
      <Card className="mx-auto flex w-full max-w-lg flex-col items-center gap-4 p-8 text-center text-ink">
        <div role="status" className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">Sent to the kitchen</h2>
          <p className="text-5xl font-bold tracking-wider">{sent.reference}</p>
          {sent.changePence !== null && <p className="text-3xl font-bold">Change: {formatPence(sent.changePence)}</p>}
          <p className="text-lg">{sent.toPay ? `${formatPence(sent.totalPence)} to pay at pickup` : `${formatPence(sent.totalPence)} paid`}</p>
        </div>
        <Button
          size="lg"
          fullWidth
          autoFocus
          onClick={startNew}
        >
          New order
        </Button>
        <Link href={`/staff/orders/${sent.id}`} className={buttonClass({ variant: "ghost" })}>
          Details or cancel
        </Link>
      </Card>
    );
  }
  return <NewOrder key={round} locationId={locationId} menus={menus} onSent={setSent} onStartNew={startNew} />;
}

function NewOrder({ locationId, menus, onSent, onStartNew }: { locationId: string; menus: StorefrontMenu[]; onSent: (sent: Sent) => void; onStartNew: () => void }) {
  const pad = useOrderPad(menus);
  const [kind, setKind] = useState<TillKind>("eat_in");
  const [chosenPayment, setPayment] = useState<TillPayment>("cash");
  const [received, setReceived] = useState("");
  const [failure, setFailure] = useState<Extract<TillResult, { ok: false }> | null>(null);
  const [busy, setBusy] = useState(false);
  /** One per order, so pressing the button again after a lost connection can't send it twice. */
  const key = useRef<string | null>(null);

  const { lines, gone, total } = pad;
  const payment = chosenPayment === "later" && kind !== "phone" ? "cash" : chosenPayment;
  const cash = cashGiven(payment === "cash" ? received : "", total);
  const errors = failure?.fieldErrors ?? {};

  async function send(form: FormData) {
    if (lines.length === 0 || gone || cash.problem) return;
    const text = (name: string) => String(form.get(name) ?? "").trim();
    key.current ??= crypto.randomUUID();
    setBusy(true);
    setFailure(null);
    const result = await placeTillOrderAction(locationId, {
      idempotencyKey: key.current,
      kind,
      ...(kind === "eat_in" ? { table: text("table") } : {}),
      ...(kind === "phone" ? { name: text("name"), phone: text("phone") } : text("name") ? { name: text("name") } : {}),
      payment,
      allergies: pad.hasAllergy ? text("allergies") : undefined,
      lines: pad.toSend(),
      expectedTotalPence: total,
    }).catch((): TillResult => ({ ok: false, code: "network", message: "No connection. Try again: the order can’t be sent twice." }));
    setBusy(false);
    if (result.ok) onSent({ ...result.order, changePence: cash.changePence, toPay: payment === "later" });
    else setFailure(result);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
      <DishMenu menus={menus} busy={busy} notice={pad.notice} onAdd={pad.add} />

      <Card className="flex flex-col gap-4">
        <h2 className="text-xl font-bold text-ink">Order</h2>
        <OrderLines pad={pad} />
        {/* Not a form action: React would empty the fields after a failed try. */}
        <form
          noValidate
          aria-label="Order"
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void send(new FormData(event.currentTarget));
          }}
        >
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-2 font-semibold text-ink">Kind of order</legend>
            {KINDS.map((o) => (
              <ChoiceRow key={o.key} type="radio" name="kind" label={o.label} checked={kind === o.key} onChange={() => setKind(o.key)} />
            ))}
          </fieldset>
          {kind === "eat_in" && <TextField label="Table number" name="table" autoComplete="off" required maxLength={10} error={errors.table} />}
          <TextField label={kind === "phone" ? "Name" : "Name (optional)"} name="name" autoComplete="off" required={kind === "phone"} maxLength={80} error={errors.name} />
          {kind === "phone" && <TextField label="Phone number" name="phone" type="tel" autoComplete="off" hint="Ask for it, in case something is wrong." required maxLength={20} error={errors.phone} />}

          <AllergyFields pad={pad} error={errors.allergies} />

          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-2 font-semibold text-ink">Payment</legend>
            <ChoiceRow type="radio" name="payment" label="Cash" checked={payment === "cash"} onChange={() => setPayment("cash")} />
            <ChoiceRow type="radio" name="payment" label="Card" checked={payment === "card"} onChange={() => setPayment("card")} />
            {kind === "phone" && (
              <div className="col-span-2">
                <ChoiceRow type="radio" name="payment" label="Pay at pickup" checked={payment === "later"} onChange={() => setPayment("later")} />
              </div>
            )}
          </fieldset>
          <p className="flex justify-between text-2xl font-bold text-ink">
            <span>Total</span> <span className="tabular-nums">{formatPence(total)}</span>
          </p>
          {payment === "cash" && total > 0 && <CashFields total={total} received={received} onChange={setReceived} cash={cash} />}

          {failure && (
            <ErrorState title={failure.message}>
              {failure.orderId && (
                <span className="flex flex-wrap items-center gap-4">
                  <Link href={`/staff/orders/${failure.orderId}`} className="inline-flex min-h-11 items-center font-semibold underline">
                    Open that order
                  </Link>
                  <Button variant="secondary" onClick={onStartNew}>
                    Start a new order
                  </Button>
                </span>
              )}
            </ErrorState>
          )}
          <Button type="submit" size="lg" fullWidth loading={busy} loadingLabel="Sending…" disabled={lines.length === 0 || gone || cash.problem !== undefined}>
            {payment === "later" ? "Send to the kitchen" : `Paid ${formatPence(total)}, send`}
          </Button>
        </form>
      </Card>
    </div>
  );
}
