"use client";

import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { Appearance, Stripe } from "@stripe/stripe-js";
import { loadStripe } from "@stripe/stripe-js/pure"; // loads Stripe's script when asked, not on every page
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Button } from "@/components/ui/Button";
import { ErrorState, LoadingState } from "@/components/ui/states";

export type CardHandle = {
  /** Checks the card and swaps it for a token at Stripe. Call it straight from the button: Apple Pay and Google Pay open their own window here. */
  token(): Promise<{ ok: true; token: string } | { ok: false; message: string }>;
  /** Opens the bank's own window. How it went is for our server to say, not for this browser. */
  askBank(clientSecret: string): Promise<void>;
};
type Props = { stripeKey: string; amountPence: number; onReady: (ready: boolean) => void; ref: Ref<CardHandle> };

/**
 * Stripe's card form, with Apple Pay and Google Pay where the phone has them (ADR 0040). The fields are a page of Stripe's inside
 * ours: what is typed there never reaches our code or our server.
 */
export function CardPayment({ stripeKey, ...form }: Props) {
  const [attempt, setAttempt] = useState(0);
  return <CardForm key={attempt} stripeKey={stripeKey} {...form} onRetry={() => setAttempt((n) => n + 1)} />;
}

function CardForm({ stripeKey, amountPence, onReady, onRetry, ref }: Props & { onRetry: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [stripe, setStripe] = useState<Stripe | null>(null);
  const [look, setLook] = useState<Appearance | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let gone = false;
    loadStripe(stripeKey, { developerTools: { assistant: { enabled: false } } }).then(
      (loaded) => gone || (loaded ? setStripe(loaded) : setFailed(true)),
      () => gone || setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [stripeKey]);

  // Stripe's page can't see our colours, so it gets them, again when the phone changes between light and dark.
  useEffect(() => {
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const read = () => box.current && setLook(appearance(getComputedStyle(box.current), dark.matches));
    read();
    dark.addEventListener("change", read);
    return () => dark.removeEventListener("change", read);
  }, []);

  function change(isReady: boolean) {
    setReady(isReady);
    onReady(isReady);
  }

  return (
    <div ref={box}>
      {failed ? (
        <div className="flex flex-col items-start gap-3">
          <ErrorState icon title="The card form didn’t load.">Your basket and your details are still here.</ErrorState>
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          {!ready && <LoadingState label="Loading the card form…" rows={2} />}
          {stripe && look && (
            <Elements
              stripe={stripe}
              // Must say the same as the server (stripe-provider.ts). "card" includes Apple Pay and Google Pay.
              options={{ mode: "payment", amount: amountPence, currency: "gbp", captureMethod: "manual", allowedPaymentMethodTypes: ["card"], locale: "en-GB", appearance: look }}
            >
              <Fields
                ref={ref}
                onReady={() => change(true)}
                onFailed={() => {
                  change(false);
                  setFailed(true);
                }}
              />
            </Elements>
          )}
        </>
      )}
    </div>
  );
}

function Fields({ ref, onReady, onFailed }: { ref: Ref<CardHandle>; onReady: () => void; onFailed: () => void }) {
  const stripe = useStripe();
  const elements = useElements();

  useImperativeHandle(
    ref,
    () => ({
      async token() {
        const wrong = (message = "Check your card details.") => ({ ok: false as const, message });
        if (!stripe || !elements) return wrong("The card form isn’t ready yet. Try again.");
        const checked = await elements.submit();
        if (checked.error) return wrong(checked.error.message);
        const { confirmationToken, error } = await stripe.createConfirmationToken({ elements });
        return confirmationToken ? { ok: true, token: confirmationToken.id } : wrong(error?.message);
      },
      async askBank(clientSecret) {
        await stripe?.handleNextAction({ clientSecret });
      },
    }),
    [stripe, elements],
  );

  return (
    <PaymentElement
      onReady={onReady}
      onLoadError={onFailed}
      options={{ layout: "tabs", wallets: { applePay: "auto", googlePay: "auto", link: "never" }, defaultValues: { billingDetails: { address: { country: "GB" } } } }}
    />
  );
}

/** Our design tokens in Stripe's words. Only plain colours work there, not variables. */
function appearance(style: CSSStyleDeclaration, dark: boolean): Appearance {
  const token = (name: string) => style.getPropertyValue(name).trim() || undefined;
  return {
    theme: dark ? "night" : "stripe",
    variables: {
      colorPrimary: token("--color-primary-600"),
      colorBackground: token("--color-surface"),
      colorText: token("--color-ink"),
      colorTextSecondary: token("--color-ink-muted"),
      colorTextPlaceholder: token("--color-ink-muted"),
      colorDanger: token("--color-danger-700"),
      borderRadius: token("--radius-md"),
      fontSizeBase: "16px", // smaller makes an iPhone zoom in
      fontFamily: "system-ui, sans-serif",
    },
    rules: {
      ".Input": { border: `1px solid ${token("--color-border-strong")}` },
      ".Input:focus": { outline: `3px solid ${token("--color-focus")}`, boxShadow: "none" },
      ".Label": { fontWeight: "600" },
    },
  };
}
