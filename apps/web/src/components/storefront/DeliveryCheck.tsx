"use client";

import { useState, type FormEvent } from "react";
import { checkDeliveryAction, type DeliveryResult } from "@/app/order/actions";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/states";
import { TextField } from "@/components/ui/TextField";
import { answerText } from "@/lib/delivery";

/** "Do you deliver to me?", before anyone fills a basket. */
export function DeliveryCheck({ locationSlug }: { locationSlug: string }) {
  const [result, setResult] = useState<DeliveryResult | null>(null);
  const [checking, setChecking] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checking) return;
    const field = event.currentTarget.elements.namedItem("postcode") as HTMLInputElement;
    setChecking(true);
    const next = await checkDeliveryAction(locationSlug, field.value).catch((): DeliveryResult => ({ ok: false, message: "We couldn’t check your postcode just now. Please try again." }));
    setResult(next);
    setChecking(false);
    if (!next.ok && next.fieldError) field.focus();
  }

  const said = result?.ok ? answerText(result.answer) : null;
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-ink">Do we deliver to you?</h2>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <TextField label="Your postcode" name="postcode" autoComplete="postal-code" maxLength={10} placeholder="WA14 1AB" className="uppercase placeholder:normal-case" error={result?.ok === false ? result.fieldError : undefined} />
        <div>
          <Button type="submit" variant="secondary" loading={checking} loadingLabel="Checking…">
            Check postcode
          </Button>
        </div>
      </form>
      {result?.ok === false && !result.fieldError && <ErrorState title={result.message} />}
      <div role="status" className="text-ink empty:hidden">
        {said && (
          <>
            <p className="font-semibold">{said.title}</p>
            <p>{said.text}</p>
            {/* Until the checkout can take an address (ADR 0018). */}
            {result?.ok && result.answer.delivers && <p className="pt-1 text-sm text-ink-muted">Delivery orders open soon. For now, please collect your order.</p>}
          </>
        )}
      </div>
    </Card>
  );
}
