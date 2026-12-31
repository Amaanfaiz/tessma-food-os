"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { placeOrderAction, type CheckoutResult } from "@/app/order/actions";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { ChoiceRow } from "@/components/ui/ChoiceRow";
import { DiscountLines } from "@/components/ui/DiscountLines";
import { Price } from "@/components/ui/Price";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { TextField } from "@/components/ui/TextField";
import { BackLink } from "./BackLink";
import { CardPayment, type CardHandle } from "./CardPayment";
import { EmptyCard } from "./EmptyCard";
import { tryAgainText } from "./OrdersOffNote";
import { mentionsAllergy } from "@/lib/basket";
import { useBasket } from "@/lib/basket-store";
import { checkoutKey, forgetCheckoutKey, isSettled } from "@/lib/checkout-key";
import { arrivalTime, slotDay, slotTime } from "@/lib/collection-text";
import { CUSTOMER_SIGN_IN_PATH, withNext } from "@/lib/customer";
import { arrivalAfter, feeText, isWholePostcode, tidy } from "@/lib/delivery";
import { useDiscountCode } from "@/lib/discount-code";
import { pointsText, takenOff } from "@/lib/loyalty";
import { formatPence } from "@/lib/money";
import type { CollectionSlots, StorefrontLocation } from "@/lib/storefront-types";
import { toLines, usePricedBasket } from "@/lib/use-priced-basket";

type Props = {
  locationSlug: string;
  locationName: string;
  slots: CollectionSlots;
  delivery?: StorefrontLocation["delivery"];
  /** Signed in: fills in the form. null = guest. */
  customer: { name: string; phone: string | null } | null;
  /** null = no payment company is connected: the payment is simulated. */
  stripeKey?: string | null;
};

const PAYMENTS = [
  { token: "test_approve", label: "Approve the payment" },
  { token: "test_decline", label: "Decline the payment" },
];

/**
 * Checkout, as a guest or signed in: name, phone, collection or delivery, a time and a payment. The details typed
 * here are sent with the order only, never kept in the browser. The order button is safe to press again.
 */
export function CheckoutView({ locationSlug, locationName, slots, delivery = "none", customer, stripeKey = null }: Props) {
  const router = useRouter();
  const slotId = useId();
  const [items, updateBasket] = useBasket(locationSlug);
  const [code, setCode] = useDiscountCode(locationSlug);
  const [usePoints, setUsePoints] = useState(false);
  const [isDelivery, setIsDelivery] = useState(false);
  const [postcode, setPostcode] = useState("");
  const [slot, setSlot] = useState("");
  /** null = not touched. Someone who wrote about an allergy in a dish's note finds the box open. */
  const [allergyTicked, setAllergyTicked] = useState<boolean | null>(null);
  const [cutlerySets, setCutlerySets] = useState(0);
  const [napkins, setNapkins] = useState(false);
  const { current, last, retry } = usePricedBasket(locationSlug, items, code, usePoints, isDelivery && isWholePostcode(postcode) ? tidy(postcode) : "");
  const [failure, setFailure] = useState<Extract<CheckoutResult, { ok: false }> | null>(null);
  const [sending, setSending] = useState(false);
  const [placed, setPlaced] = useState(false);
  const card = useRef<CardHandle>(null);
  const [cardReady, setCardReady] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // The button is below the fields: bring the first problem into view and into focus.
  useEffect(() => {
    if (!failure) return;
    const form = formRef.current;
    const target = form?.querySelector<HTMLElement>("[aria-invalid=true]") ?? form?.querySelector<HTMLElement>("[data-failure]");
    target?.focus();
  }, [failure]);

  const page = (content: React.ReactNode) => (
    <div className="flex max-w-xl flex-col gap-6">
      <header>
        <BackLink href={`/order/${locationSlug}/basket`}>Back to your basket</BackLink>
        <h1 className="mt-2 text-3xl font-bold text-ink">Checkout</h1>
      </header>
      {content}
    </div>
  );

  if (placed) return <LoadingState label="Order placed. Opening it…" />;
  if (items.length === 0) {
    return page(
      <EmptyCard icon="bag" title="Your basket is empty">
        Add something at {locationName} first.
      </EmptyCard>,
    );
  }
  if (slots.ordersOff) {
    return page(
      <EmptyCard icon="shop" title={`${locationName} isn’t taking orders right now`}>
        {tryAgainText(slots)} Your basket is saved on this device.{failure?.code === "orders_off" && " You haven’t been charged."}
      </EmptyCard>,
    );
  }
  if (slots.days.length === 0) {
    return page(
      <EmptyCard icon="shop" title={`${locationName} isn’t taking orders right now`}>
        Your basket is saved on this device. Please try again later.
      </EmptyCard>,
    );
  }
  // Later changes (using points) are priced inside the form, so nothing typed is lost.
  if (current === null && last === null && !failure) return page(<LoadingState label="Checking prices…" />);
  if (current && !current.ok) {
    return page(
      <>
        <ErrorState icon title={current.message}>Your basket is saved on this device.</ErrorState>
        <div>
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        </div>
      </>,
    );
  }
  const basket = current?.ok ? current.basket : null;
  const priced = basket ?? (last?.ok ? last.basket : null);
  const points = basket?.points ?? (last?.ok ? last.basket.points : null);
  // Known once the postcode is whole and the server has answered.
  const quote = isDelivery ? (basket ?? (last?.ok ? last.basket : null))?.delivery : null;
  const times = !isDelivery || (quote && !quote.problem);
  const slotChosen = slots.days.some((d) => d.slots.includes(slot)) ? slot : slots.days[0].slots[0];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!basket || sending) return;
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    if (isDelivery && !basket.delivery) {
      setFailure({ ok: false, code: "validation_failed", message: "Check the highlighted fields.", fieldErrors: { postcode: "Enter a whole UK postcode, like WA14 1AB." } });
      return;
    }
    setSending(true);
    let result: CheckoutResult;
    try {
      let paymentToken = text("paymentToken");
      if (stripeKey) {
        const paid = await card.current?.token();
        if (!paid?.ok) {
          // Stripe says what is wrong next to the field itself.
          setFailure({ ok: false, code: "card", message: paid?.message ?? "The card form isn’t ready yet. Try again.", fieldErrors: {} });
          setSending(false);
          return;
        }
        paymentToken = paid.token;
      }
      const order = {
        idempotencyKey: checkoutKey(locationSlug),
        name: text("name"),
        phone: text("phone"),
        collectionAt: text("collectionAt"),
        paymentToken,
        expectedTotalPence: basket.totalPence,
        lines: toLines(items),
        discountCode: code,
        usePoints,
        delivery: isDelivery ? { line1: text("line1"), line2: text("line2"), city: text("city"), postcode, driverNote: text("driverNote") } : undefined,
        allergies: form.has("allergies") ? text("allergies") : undefined,
        cutlerySets,
        napkins,
      };
      result = await placeOrderAction(locationSlug, order);
      if (result.ok && result.bankSecret) {
        await card.current?.askBank(result.bankSecret);
        // The same order again: the server asks Stripe what the bank said.
        result = await placeOrderAction(locationSlug, order);
        if (result.ok && result.bankSecret) result = { ok: false, code: "bank_waiting", message: "Your bank hasn’t approved the payment yet. Try again.", fieldErrors: {} };
      }
    } catch {
      // The connection dropped, so the order may exist: keep the key and let them press again.
      result = { ok: false, code: "unreachable", message: "We couldn’t confirm your order. Try again: you won’t be charged twice.", fieldErrors: {} };
    }
    if (result.ok) {
      setPlaced(true);
      forgetCheckoutKey(locationSlug);
      router.replace(`/order/${locationSlug}/orders/${result.orderId}`);
      updateBasket(() => []);
      setCode("");
      return;
    }
    if (isSettled(result.code)) forgetCheckoutKey(locationSlug);
    if (result.code === "basket_changed" || result.code === "delivery_unavailable") retry();
    if (result.code === "slot_unavailable" || result.code === "orders_off") router.refresh();
    setFailure(result);
    setSending(false);
  }

  const errors = failure?.fieldErrors ?? {};
  const slotError = errors.collectionAt ?? (failure?.code === "slot_unavailable" ? failure.message : undefined);
  const { timeZone } = slots;
  const hasAllergy = allergyTicked ?? items.some((i) => mentionsAllergy(i.note));

  return page(
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      {failure && (
        <div data-failure tabIndex={-1}>
          <ErrorState icon title={failure.message}>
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

      <Card role="group" aria-labelledby="details-title" className="flex flex-col gap-5">
        <h2 id="details-title" className="text-xl font-bold text-ink">
          Your details
        </h2>
        {customer ? (
          <p className="text-ink-muted">You’re signed in, so this order will be in your account.</p>
        ) : (
          <p className="text-ink-muted">
            <Link href={withNext(CUSTOMER_SIGN_IN_PATH, `/order/${locationSlug}/checkout`)} className="font-semibold text-primary-700 underline">
              Sign in
            </Link>{" "}
            to keep this order in your account, or carry on as a guest.
          </p>
        )}
        <TextField label="Name" name="name" autoComplete="name" required maxLength={80} defaultValue={customer?.name} error={errors.name} />
        <TextField
          label="Phone number"
          name="phone"
          type="tel"
          autoComplete="tel"
          hint="Only used if there’s a problem with your order. This is a demo: use 07700 900123."
          required
          maxLength={20}
          defaultValue={customer?.phone ?? undefined}
          error={errors.phone}
        />
      </Card>

      <Card role="group" aria-labelledby="where-title" className="flex flex-col gap-5">
        <h2 id="where-title" className="text-xl font-bold text-ink">
          {delivery === "on" || isDelivery ? "Collection or delivery" : "Collection"}
        </h2>
        {(delivery === "on" || isDelivery) && (
          <div role="radiogroup" aria-labelledby="where-title" className="flex flex-col gap-2">
            <ChoiceRow type="radio" name="fulfilment" label="I’ll collect it" checked={!isDelivery} onChange={() => setIsDelivery(false)} />
            <ChoiceRow type="radio" name="fulfilment" label="Deliver it to me" checked={isDelivery} onChange={() => setIsDelivery(true)} />
          </div>
        )}
        {delivery === "paused" && !isDelivery && <p className="text-ink-muted">Delivery is paused right now.</p>}
        {isDelivery && (
          <>
            <div className="flex flex-col gap-2">
              <TextField
                label="Postcode"
                name="postcode"
                autoComplete="postal-code"
                required
                maxLength={10}
                className="uppercase"
                value={postcode}
                onChange={(event) => setPostcode(event.target.value)}
                error={errors.postcode && !quote ? errors.postcode : undefined}
              />
              <p role="status" className={cx("empty:hidden", quote?.problem ? "font-medium text-danger-700" : "text-ink")}>
                {quote && (quote.problem ?? `${feeText(quote)} to ${quote.postcode}.`)}
              </p>
            </div>
            <TextField label="Address" name="line1" autoComplete="address-line1" hint="House number and street. This is a demo: use a made-up address." required maxLength={120} error={errors.line1} />
            <TextField label="Flat, building or floor (optional)" name="line2" autoComplete="address-line2" maxLength={120} error={errors.line2} />
            <TextField label="Town or city" name="city" autoComplete="address-level2" required maxLength={80} error={errors.city} />
            <TextField label="Note for the driver (optional)" name="driverNote" autoComplete="off" hint="For example: ring the bell, leave it at the door." maxLength={200} error={errors.driverNote} />
          </>
        )}
        {!times && !quote && <p className="text-ink-muted">Enter your postcode to see the fee and delivery times.</p>}
        {times && <div className="flex flex-col gap-1.5">
          <label htmlFor={slotId} className="font-semibold text-ink">
            {isDelivery ? "Delivery time" : `Collect from ${locationName}`}
          </label>
          {slots.busyMinutes !== null && <p className="text-ink-muted">The kitchen is busy: a new order takes about {slots.busyMinutes} minutes{isDelivery && ", and then the way to you"}.</p>}
          {slotError && (
            <p id={`${slotId}-error`} className="text-sm font-semibold text-danger-700">
              <span aria-hidden="true">! </span>
              {slotError}
            </p>
          )}
          <select
            id={slotId}
            name="collectionAt"
            value={slotChosen}
            onChange={(event) => setSlot(event.target.value)}
            required
            aria-invalid={slotError ? true : undefined}
            aria-describedby={slotError ? `${slotId}-error` : undefined}
            className="min-h-12 w-full rounded-md border border-border-strong bg-surface px-3 text-base text-ink aria-invalid:border-danger-600"
          >
            {slots.days.map((day) => (
              <optgroup key={day.date} label={slotDay(day.slots[0], timeZone)}>
                {day.slots.map((iso) => (
                  <option key={iso} value={iso}>
                    {slotDay(quote ? arrivalAfter(iso, quote).from : iso, timeZone)}, {quote ? arrivalTime(arrivalAfter(iso, quote), timeZone) : slotTime(iso, timeZone)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>}
      </Card>

      <Card role="group" aria-labelledby="allergy-title" className="flex flex-col gap-4">
        <h2 id="allergy-title" className="text-xl font-bold text-ink">
          Allergies
        </h2>
        <ChoiceRow type="checkbox" name="hasAllergy" label="Someone eating this has a food allergy" checked={hasAllergy} onChange={(event) => setAllergyTicked(event.target.checked)} />
        {hasAllergy && (
          <>
            <TextField label="What are they allergic to?" name="allergies" autoComplete="off" hint="For example: peanuts and sesame." required maxLength={200} error={errors.allergies} />
            <p className="text-ink">
              The kitchen has to read this before accepting your order. Everything is cooked in one kitchen, so we can’t promise that a dish is free of traces. If the allergy is serious, contact the kitchen
              before you order.
            </p>
          </>
        )}
      </Card>

      <Card role="group" aria-labelledby="packing-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="packing-title" className="text-xl font-bold text-ink">
            Cutlery and napkins
          </h2>
          <p className="text-ink-muted">Free, but only packed if you ask: it saves waste. The cutlery is wooden.</p>
        </div>
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-3">
          <span className="font-semibold text-ink">Sets of knife, fork and spoon</span>
          <QuantityStepper label="cutlery sets" value={cutlerySets} min={0} max={20} onChange={setCutlerySets} />
        </div>
        <ChoiceRow type="checkbox" name="napkins" label="Add napkins" checked={napkins} onChange={(event) => setNapkins(event.target.checked)} />
      </Card>

      {stripeKey ? (
        <Card role="group" aria-labelledby="payment-title" className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="payment-title" className="text-xl font-bold text-ink">
              Payment
            </h2>
            <p className="text-ink-muted">Your money is only held now. It is taken when the kitchen accepts your order.</p>
          </div>
          <p className="rounded-md bg-info-50 p-3 text-info-700">
            This is a demo, so never type a real card. Use 4242 4242 4242 4242, any later date and any 3 digits.
          </p>
          <CardPayment ref={card} stripeKey={stripeKey} amountPence={priced?.totalPence || 100} onReady={setCardReady} />
        </Card>
      ) : (
        <Card>
          <fieldset aria-describedby="payment-hint" className="flex flex-col gap-2">
            <legend className="mb-1 font-heading text-xl font-bold text-ink">Test payment</legend>
            <p id="payment-hint" className="mb-2 text-sm text-ink-muted">
              No card and no money: choose what the payment should do.
            </p>
            {PAYMENTS.map((p, i) => (
              <ChoiceRow key={p.token} type="radio" name="paymentToken" value={p.token} label={p.label} defaultChecked={i === 0} />
            ))}
          </fieldset>
        </Card>
      )}

      <Card role="group" aria-labelledby="summary-title" className="flex flex-col gap-3">
        <h2 id="summary-title" className="text-xl font-bold text-ink">
          Your order
        </h2>
        {points && points.canUse > 0 && (
          <ChoiceRow
            type="checkbox"
            name="usePoints"
            label={`Use ${pointsText(points.canUse)}`}
            detail={`${formatPence(points.canUsePence)} off`}
            checked={usePoints}
            onChange={(event) => setUsePoints(event.target.checked)}
          />
        )}
        {basket ? (
          <>
            <ul className="divide-y divide-border border-b border-border">
              {basket.lines.map((line, i) => (
                <li key={i} className="flex items-baseline justify-between gap-4 py-2 text-ink">
                  <span>
                    {line.quantity} × {line.name}
                    {line.options.length > 0 && ` (${line.options.map((o) => o.name).join(", ")})`}
                    {items[i]?.note && <span className="block text-sm text-ink-muted">Note: {items[i].note}</span>}
                  </span>
                  <Price pence={line.lineTotalPence} />
                </li>
              ))}
            </ul>
            <DiscountLines subtotalPence={basket.subtotalPence} taken={takenOff(basket)} deliveryPence={quote && !(quote.problem && quote.feePence === 0) ? quote.feePence : null} />
            {basket.discount?.problem && (
              <p className="text-ink">
                Code {basket.discount.code} isn’t used: {basket.discount.problem}
              </p>
            )}
            {isDelivery && !quote && <p className="text-ink-muted">The delivery fee is added once we know your postcode.</p>}
            <p className="flex items-baseline justify-between gap-4 font-heading text-lg font-semibold text-ink">
              Total <Price pence={basket.totalPence} weight="bold" className="text-xl" />
            </p>
          </>
        ) : (
          <LoadingState label="Checking prices…" rows={1} />
        )}
        {quote?.problem && <p className="font-medium text-danger-700">{quote.problem}</p>}
        {basket && !basket.canCheckout && basket.lines.some((l) => l.problem) && (
          <p className="font-medium text-danger-700">Some items can’t be ordered any more. Go back to your basket to remove them.</p>
        )}
      </Card>
      <Button type="submit" size="lg" fullWidth loading={sending} loadingLabel="Placing your order…" disabled={!basket?.canCheckout || (stripeKey !== null && !cardReady)}>
        {basket && (!isDelivery || quote) ? `Place order · ${formatPence(basket.totalPence)}` : "Place order"}
      </Button>
    </form>,
  );
}
