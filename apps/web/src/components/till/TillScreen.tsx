"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { placeTillOrderAction } from "@/app/staff/till-actions";
import { DishNote } from "@/components/storefront/DishNote";
import { OptionsDialog } from "@/components/storefront/AddToBasket";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChoiceRow } from "@/components/ui/ChoiceRow";
import { cx } from "@/components/ui/cx";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { TextField } from "@/components/ui/TextField";
import { addItem, itemKey, mentionsAllergy, setNote, setQuantity, tidyNote, type BasketItem } from "@/lib/basket";
import { formatPence, parsePounds, penceToInput } from "@/lib/money";
import { canBeOrdered, chosenOptions, unitPricePence, type Selections } from "@/lib/options";
import type { StorefrontBrand, StorefrontMenu, StorefrontProduct } from "@/lib/storefront-types";
import { likelyCash, priceNow, type TillKind, type TillPayment, type TillReceipt, type TillResult } from "@/lib/till";

const NOTE_HINT = "For example: no onions, less spicy. An allergy has its own box in the order.";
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
  const [brandSlug, setBrandSlug] = useState(menus[0].brand.slug);
  const [items, setItems] = useState<BasketItem[]>([]);
  const [choosing, setChoosing] = useState<{ brand: StorefrontBrand; product: StorefrontProduct } | null>(null);
  const [notice, setNotice] = useState("");
  const [kind, setKind] = useState<TillKind>("eat_in");
  const [chosenPayment, setPayment] = useState<TillPayment>("cash");
  const [received, setReceived] = useState("");
  /** null = not touched. A dish's note about an allergy opens the box. */
  const [allergyTicked, setAllergyTicked] = useState<boolean | null>(null);
  const [failure, setFailure] = useState<Extract<TillResult, { ok: false }> | null>(null);
  const [busy, setBusy] = useState(false);
  /** One per order, so pressing the button again after a lost connection can't send it twice. */
  const key = useRef<string | null>(null);

  const menu = menus.find((m) => m.brand.slug === brandSlug) ?? menus[0];
  const payment = chosenPayment === "later" && kind !== "phone" ? "cash" : chosenPayment;
  const lines = items.map((item) => ({ item, key: itemKey(item), unitPence: priceNow(menus, item) }));
  const gone = lines.some((l) => l.unitPence === null);
  const total = lines.reduce((n, l) => n + (l.unitPence ?? 0) * l.item.quantity, 0);
  const hasAllergy = allergyTicked ?? items.some((i) => mentionsAllergy(i.note));
  const cash = payment === "cash" && received.trim() !== "" ? parsePounds(received) : null;
  const cashProblem =
    payment !== "cash" || received.trim() === "" ? undefined : cash === null ? "Enter an amount, like 20 or 20.50." : cash < total ? `That is ${formatPence(total - cash)} too little.` : undefined;
  const errors = failure?.fieldErrors ?? {};

  function add(brand: StorefrontBrand, product: StorefrontProduct, selections: Selections, quantity: number, note: string) {
    const chosen = chosenOptions(product.optionGroups, selections);
    const result = addItem(items, {
      productId: product.id,
      name: product.name,
      brandSlug: brand.slug,
      brandName: brand.name,
      brandColor: brand.primaryColor,
      optionIds: chosen.map((o) => o.id),
      optionNames: chosen.map((o) => o.name),
      quantity,
      note: tidyNote(note),
      estimatePence: unitPricePence(product, selections),
    });
    setItems(result.items);
    setNotice(result.added ? `Added ${quantity} × ${product.name}.` : "The order is full.");
  }

  async function send(form: FormData) {
    if (items.length === 0 || gone || cashProblem) return;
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
      allergies: hasAllergy ? text("allergies") : undefined,
      lines: items.map(({ productId, optionIds, quantity, note }) => ({ productId, optionIds, quantity, note })),
      expectedTotalPence: total,
    }).catch((): TillResult => ({ ok: false, code: "network", message: "No connection. Try again: the order can’t be sent twice." }));
    setBusy(false);
    if (result.ok) onSent({ ...result.order, changePence: cash === null ? null : cash - result.order.totalPence, toPay: payment === "later" });
    else setFailure(result);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
      <section aria-label="Menu" className="flex min-w-0 flex-col gap-5">
        <div role="group" aria-label="Brands" className="flex flex-wrap gap-2">
          {menus.map(({ brand }) => (
            <button
              key={brand.slug}
              type="button"
              aria-pressed={brand === menu.brand}
              onClick={() => setBrandSlug(brand.slug)}
              className={cx(
                "min-h-12 rounded-md border px-4 text-lg font-semibold",
                brand === menu.brand ? "border-primary-600 bg-primary-600 text-on-primary" : "border-border-strong bg-surface text-ink hover:bg-canvas",
              )}
            >
              {brand.name}
            </button>
          ))}
        </div>
        {menu.categories.length === 0 && <EmptyState title="No dishes yet" />}
        {menu.categories.map((c) => (
          <section key={c.id} aria-label={c.name} className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold text-ink">{c.name}</h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {c.products.map((p) => {
                const soldOut = !canBeOrdered(p);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      disabled={soldOut || busy}
                      onClick={() => (p.optionGroups.length === 0 ? add(menu.brand, p, {}, 1, "") : setChoosing({ brand: menu.brand, product: p }))}
                      className="flex h-full min-h-20 w-full flex-col justify-between gap-1 rounded-md border border-border-strong bg-surface p-3 text-left text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:bg-canvas disabled:text-ink-muted"
                    >
                      <span className="font-semibold">{p.name}</span>
                      <span>{soldOut ? "Sold out" : formatPence(p.pricePence)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <p role="status" className="sr-only">
          {notice}
        </p>
      </section>

      <Card className="flex flex-col gap-4">
        <h2 className="text-xl font-bold text-ink">Order</h2>
        {lines.length === 0 ? (
          <p className="text-ink-muted">Tap a dish to start.</p>
        ) : (
          <ul className="flex flex-col">
            {lines.map(({ item, key: k, unitPence }) => (
              <li key={k} className="flex flex-col gap-1 border-b border-border py-3 first:pt-0">
                <div className="flex justify-between gap-3 text-ink">
                  <p className="min-w-0 font-semibold">
                    {item.name}
                    {item.optionNames.length > 0 && <span className="block text-sm font-normal">{item.optionNames.join(", ")}</span>}
                    <span className="block text-sm font-normal text-ink-muted">{item.brandName}</span>
                  </p>
                  <span className="tabular-nums">{unitPence === null ? "–" : formatPence(unitPence * item.quantity)}</span>
                </div>
                {unitPence === null && <p className="font-semibold text-danger-700">Not available any more. Remove it.</p>}
                <DishNote dish={item.name} note={item.note} hint={NOTE_HINT} onSave={(note) => setItems((all) => setNote(all, k, note))} />
                <div className="flex items-center justify-between gap-2">
                  <QuantityStepper value={item.quantity} label={item.name} onChange={(n) => setItems((all) => setQuantity(all, k, n))} />
                  <Button variant="remove" aria-label={`Remove ${item.name}`} onClick={() => setItems((all) => setQuantity(all, k, 0))}>
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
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

          <ChoiceRow type="checkbox" name="hasAllergy" label="Someone has a food allergy" checked={hasAllergy} onChange={(event) => setAllergyTicked(event.target.checked)} />
          {hasAllergy && <TextField label="What are they allergic to?" name="allergies" autoComplete="off" hint="The kitchen has to read it before accepting." required maxLength={200} error={errors.allergies} />}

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
          {payment === "cash" && total > 0 && (
            <div className="flex flex-col gap-3">
              <TextField label="Cash received (optional)" name="received" inputMode="decimal" autoComplete="off" value={received} onChange={(event) => setReceived(event.target.value)} error={cashProblem} />
              <div className="flex flex-wrap gap-2">
                {likelyCash(total).map((amount) => (
                  <Button key={amount} variant="secondary" onClick={() => setReceived(penceToInput(amount))}>
                    {formatPence(amount)}
                  </Button>
                ))}
              </div>
              <p role="status" className="text-xl font-bold text-ink empty:hidden">
                {cash !== null && !cashProblem && `Change: ${formatPence(cash - total)}`}
              </p>
            </div>
          )}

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
          <Button type="submit" size="lg" fullWidth loading={busy} loadingLabel="Sending…" disabled={items.length === 0 || gone || cashProblem !== undefined}>
            {payment === "later" ? "Send to the kitchen" : `Paid ${formatPence(total)}, send`}
          </Button>
        </form>
      </Card>

      {choosing && (
        <OptionsDialog
          brand={choosing.brand}
          product={choosing.product}
          noteHint={NOTE_HINT}
          showPicture={false}
          onClose={() => setChoosing(null)}
          onAdd={(selections, quantity, note) => {
            add(choosing.brand, choosing.product, selections, quantity, note);
            setChoosing(null);
          }}
        />
      )}
    </div>
  );
}
