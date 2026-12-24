"use client";

import { useState, type FormEvent } from "react";
import { checkDeliveryAction, type DeliveryResult } from "@/app/order/actions";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon";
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
  const delivers = result?.ok === true && result.answer.delivers;
  return (
    <Card className="flex max-w-2xl flex-col gap-4 sm:p-6">
      <h2 className="text-lg font-semibold text-ink">Do we deliver to you?</h2>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <TextField label="Your postcode" name="postcode" autoComplete="postal-code" maxLength={10} placeholder="WA14 1AB" className="uppercase placeholder:normal-case" error={result?.ok === false ? result.fieldError : undefined} />
        </div>
        <Button type="submit" size="lg" loading={checking} loadingLabel="Checking…">
          Check postcode
        </Button>
      </form>
      {result?.ok === false && !result.fieldError && <ErrorState title={result.message} />}
      <div role="status" className="text-ink empty:hidden">
        {said && (
          <div className={cx("rounded-md border p-4", delivers ? "border-success-700 bg-success-50" : "border-border-strong bg-canvas")}>
            <p className="flex items-center gap-2 font-semibold">
              {delivers && <Icon name="check" className="size-5 text-success-700" />}
              {said.title}
            </p>
            <p>{said.text}</p>
            {delivers && <p className="pt-1 text-sm">Choose delivery at the checkout.</p>}
          </div>
        )}
      </div>
    </Card>
  );
}
