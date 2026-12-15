"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { placeOrderAction, type CheckoutResult } from "@/app/order/actions";
import { Button } from "@/components/ui/Button";
import { Price } from "@/components/ui/Price";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { TextField } from "@/components/ui/TextField";
import { useBasket } from "@/lib/basket-store";
import { checkoutKey, forgetCheckoutKey, isSettled } from "@/lib/checkout-key";
import { slotDay, slotTime } from "@/lib/collection-text";
import { formatPence } from "@/lib/money";
import type { CollectionSlots } from "@/lib/storefront-types";
import { toLines, usePricedBasket } from "@/lib/use-priced-basket";

const PAYMENTS = [
  { token: "test_approve", label: "Approve the payment" },
  { token: "test_decline", label: "Decline the payment" },
];

/**
 * Guest checkout: name, phone, collection time, simulated payment. The details typed here are sent
 * with the order only, never kept in the browser. The order button is safe to press again.
 */
export function CheckoutView({ locationSlug, locationName, slots }: { locationSlug: string; locationName: string; slots: CollectionSlots }) {
  const router = useRouter();
  const slotId = useId();
  const [items, updateBasket] = useBasket(locationSlug);
  const { current, retry } = usePricedBasket(locationSlug, items);
  const [failure, setFailure] = useState<Extract<CheckoutResult, { ok: false }> | null>(null);
  const [sending, setSending] = useState(false);
  const [placed, setPlaced] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // The button is below the fields: bring the first problem into view and into focus.
  useEffect(() => {
    if (!failure) return;
    const form = formRef.current;
    const target = form?.querySelector<HTMLElement>("[aria-invalid=true]") ?? form?.querySelector<HTMLElement>("[data-failure]");
    target?.focus();
  }, [failure]);

  const back = (
    <Link href={`/order/${locationSlug}/basket`} className="inline-flex min-h-11 items-center self-start text-primary-700 underline">
      Back to your basket
    </Link>
  );
  const page = (content: React.ReactNode) => (
    <div className="flex max-w-xl flex-col gap-6">
      {back}
      <h1 className="text-3xl font-bold text-ink">Checkout</h1>
      {content}
    </div>
  );

  if (placed) return <LoadingState label="Order placed. Opening it…" />;
  if (items.length === 0) return page(<EmptyState title="Your basket is empty">Add something at {locationName} first.</EmptyState>);
  if (slots.days.length === 0) {
    return page(
      <EmptyState title={`${locationName} isn’t taking orders right now`}>Your basket is saved on this device. Please try again later.</EmptyState>,
    );
  }
  if (current === null && !failure) return page(<LoadingState label="Checking prices…" />);
  if (current && !current.ok) {
    return page(
      <>
        <ErrorState title={current.message}>Your basket is saved on this device.</ErrorState>
        <div>
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        </div>
      </>,
    );
  }
  const basket = current?.ok ? current.basket : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!basket || sending) return;
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    setSending(true);
    let result: CheckoutResult;
    try {
      result = await placeOrderAction(locationSlug, {
        idempotencyKey: checkoutKey(locationSlug),
        name: text("name"),
        phone: text("phone"),
        collectionAt: text("collectionAt"),
        paymentToken: text("paymentToken"),
        expectedTotalPence: basket.subtotalPence,
        lines: toLines(items),
      });
    } catch {
      // The connection dropped, so the order may exist: keep the key and let them press again.
      result = { ok: false, code: "unreachable", message: "We couldn’t confirm your order. Try again: you won’t be charged twice.", fieldErrors: {} };
    }
    if (result.ok) {
      setPlaced(true);
      forgetCheckoutKey(locationSlug);
      router.replace(`/order/${locationSlug}/orders/${result.orderId}`);
      updateBasket(() => []);
      return;
    }
    if (isSettled(result.code)) forgetCheckoutKey(locationSlug);
    if (result.code === "basket_changed") retry();
    if (result.code === "slot_unavailable") router.refresh();
    setFailure(result);
    setSending(false);
  }

  const errors = failure?.fieldErrors ?? {};
  const slotError = errors.collectionAt ?? (failure?.code === "slot_unavailable" ? failure.message : undefined);
  const { timeZone } = slots;

  return page(
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      {failure && (
        <div data-failure tabIndex={-1}>
          <ErrorState title={failure.message}>
            {failure.code === "payment_failed" && "Your basket is still here. You can try again."}
            {failure.code === "basket_changed" && (
              <Link href={`/order/${locationSlug}/basket`} className="font-semibold underline">
                See what changed
              </Link>
            )}
            {failure.code === "already_ordered" && failure.orderId && (
              <Link href={`/order/${locationSlug}/orders/${failure.orderId}`} className="font-semibold underline">
                See your earlier order
              </Link>
            )}
          </ErrorState>
        </div>
      )}

      <section aria-labelledby="details-title" className="flex flex-col gap-5">
        <h2 id="details-title" className="text-xl font-bold text-ink">
          Your details
        </h2>
        <TextField label="Name" name="name" autoComplete="name" required maxLength={80} error={errors.name} />
        <TextField
          label="Phone number"
          name="phone"
          type="tel"
          autoComplete="tel"
          hint="The kitchen only uses it if there’s a problem with your order. This is a demo: use 07700 900123."
          required
          maxLength={20}
          error={errors.phone}
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor={slotId} className="font-semibold text-ink">
            Collect from {locationName}
          </label>
          {slotError && (
            <p id={`${slotId}-error`} className="text-sm font-semibold text-danger-700">
              <span aria-hidden="true">! </span>
              {slotError}
            </p>
          )}
          <select
            id={slotId}
            name="collectionAt"
            required
            aria-invalid={slotError ? true : undefined}
            aria-describedby={slotError ? `${slotId}-error` : undefined}
            className="min-h-11 rounded-md border border-border-strong bg-surface px-3 text-base text-ink aria-invalid:border-danger-600"
          >
            {slots.days.map((day) => (
              <optgroup key={day.date} label={slotDay(day.slots[0], timeZone)}>
                {day.slots.map((iso) => (
                  <option key={iso} value={iso}>
                    {slotDay(iso, timeZone)}, {slotTime(iso, timeZone)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </section>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-xl font-bold text-ink">Test payment</legend>
        <p className="text-sm text-ink-muted">No card and no money: choose what the payment should do.</p>
        {PAYMENTS.map((p, i) => (
          <label key={p.token} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-border px-3 has-checked:border-primary-600">
            <input type="radio" name="paymentToken" value={p.token} defaultChecked={i === 0} className="size-5 accent-primary-600" />
            {p.label}
          </label>
        ))}
      </fieldset>

      <section aria-labelledby="summary-title" className="flex flex-col gap-3 border-t border-border pt-4">
        <h2 id="summary-title" className="text-xl font-bold text-ink">
          Your order
        </h2>
        {basket ? (
          <>
            <ul className="flex flex-col gap-1">
              {basket.lines.map((line, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span>
                    {line.quantity} × {line.name}
                    {line.options.length > 0 && <span className="text-ink-muted"> ({line.options.map((o) => o.name).join(", ")})</span>}
                  </span>
                  <Price pence={line.lineTotalPence} className="font-normal" />
                </li>
              ))}
            </ul>
            <p className="flex justify-between text-lg font-semibold">
              Total <Price pence={basket.subtotalPence} />
            </p>
          </>
        ) : (
          <LoadingState label="Checking prices…" rows={1} />
        )}
        {basket && !basket.canCheckout && (
          <p className="font-medium text-danger-700">Some items can’t be ordered any more. Go back to your basket to remove them.</p>
        )}
        <Button type="submit" size="lg" fullWidth loading={sending} loadingLabel="Placing your order…" disabled={!basket?.canCheckout}>
          {basket ? `Place order · ${formatPence(basket.subtotalPence)}` : "Place order"}
        </Button>
      </section>
    </form>,
  );
}
