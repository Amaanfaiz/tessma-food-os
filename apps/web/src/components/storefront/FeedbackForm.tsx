"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { sendFeedbackAction, type FeedbackResult } from "@/app/order/actions";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChoiceRow } from "@/components/ui/ChoiceRow";
import { ErrorState } from "@/components/ui/states";
import { TextField } from "@/components/ui/TextField";
import { RATINGS } from "@/lib/feedback";

/** Asks every customer the same thing, whatever they answer (ADR 0013). `sent`: they already did. */
export function FeedbackForm({ orderId, sent }: { orderId: string; sent: boolean }) {
  const [result, setResult] = useState<FeedbackResult | null>(sent ? { ok: true } : null);
  const [sending, setSending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const acted = useRef(false);
  const errorId = useId();

  useEffect(() => {
    if (!acted.current || !result) return; // not when the page opens on "thank you"
    if (result.ok) doneRef.current?.focus();
    else (formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]") ?? formRef.current?.querySelector<HTMLElement>("[data-failure]"))?.focus();
  }, [result]);

  if (result?.ok) {
    return (
      <Card className="flex flex-col gap-1">
        <h2 ref={doneRef} tabIndex={-1} className="text-xl font-bold text-ink">
          Thank you for your feedback
        </h2>
        <p className="text-ink-muted">It goes straight to the team.</p>
      </Card>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const data = new FormData(event.currentTarget);
    acted.current = true;
    setSending(true);
    try {
      setResult(await sendFeedbackAction(orderId, { rating: Number(data.get("rating") ?? 0), comment: String(data.get("comment") ?? "") }));
    } catch {
      setResult({ ok: false, message: "We couldn’t send your feedback. Please try again.", fieldErrors: {} });
    }
    setSending(false);
  }

  const errors = result?.fieldErrors ?? {};
  return (
    <Card>
      <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
        {result && (
          <div data-failure tabIndex={-1}>
            <ErrorState icon title={result.message} />
          </div>
        )}
        <fieldset aria-describedby={errors.rating ? errorId : undefined} className="flex flex-col gap-2">
          <legend className="mb-2 font-heading text-xl font-bold text-ink">How was your order?</legend>
          {errors.rating && (
            <p id={errorId} className="text-sm font-semibold text-danger-700">
              <span aria-hidden="true">! </span>
              {errors.rating}
            </p>
          )}
          {RATINGS.map((r) => (
            <ChoiceRow
              key={r.value}
              type="radio"
              name="rating"
              value={r.value}
              label={r.label}
              detail={`${r.value} of 5`}
              invalid={Boolean(errors.rating)}
              aria-invalid={errors.rating ? true : undefined}
            />
          ))}
        </fieldset>
        <TextField
          label="What should we know? (optional)"
          name="comment"
          hint="Only the team reads it. Please leave out names and phone numbers."
          multiline
          maxLength={1000}
          error={errors.comment}
        />
        <Button type="submit" fullWidth loading={sending} loadingLabel="Sending…">
          Send feedback
        </Button>
      </form>
    </Card>
  );
}
