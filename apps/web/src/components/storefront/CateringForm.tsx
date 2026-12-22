"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { sendEnquiryAction, type EnquiryResult } from "@/app/catering/actions";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SelectField } from "@/components/ui/SelectField";
import { ErrorState } from "@/components/ui/states";
import { TextField } from "@/components/ui/TextField";
import { ENQUIRY_FIELDS, EVENT_TYPES, type EnquiryForm } from "@/lib/catering";

/** Asks for the event and how to reach the customer. Nothing typed here is kept in the browser. */
export function CateringForm() {
  const [result, setResult] = useState<EnquiryResult | null>(null);
  const [sending, setSending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  /** One key per filled-in form: sending the same again after a lost connection can't make a second enquiry. */
  const attempt = useRef({ content: "", key: "" });

  useEffect(() => {
    if (result?.ok) doneRef.current?.focus();
    else if (result) (formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]") ?? formRef.current?.querySelector<HTMLElement>("[data-failure]"))?.focus();
  }, [result]);

  if (result?.ok) {
    return (
      <Card className="flex flex-col gap-2 p-6">
        <h2 ref={doneRef} tabIndex={-1} className="text-2xl font-bold text-ink">
          Thank you, we’ve got your enquiry
        </h2>
        <p className="text-ink">
          Your reference is <strong className="font-bold">{result.reference}</strong>. Please keep it for when we get in touch.
        </p>
        <p className="text-ink-muted">Nothing is booked yet. We’ll talk through the food and the price first.</p>
      </Card>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const data = new FormData(event.currentTarget);
    const form = Object.fromEntries(ENQUIRY_FIELDS.map((f) => [f, String(data.get(f) ?? "")])) as EnquiryForm;
    const content = JSON.stringify(form);
    if (attempt.current.content !== content) attempt.current = { content, key: crypto.randomUUID() };
    setSending(true);
    try {
      setResult(await sendEnquiryAction(attempt.current.key, form));
    } catch {
      setResult({ ok: false, message: "We couldn’t confirm that your enquiry was sent. Press the button again: it won’t be sent twice.", fieldErrors: {} });
    }
    setSending(false);
  }

  const errors = result?.fieldErrors ?? {};
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      {result && (
        <div data-failure tabIndex={-1}>
          <ErrorState icon title={result.message} />
        </div>
      )}
      <Card role="group" aria-labelledby="event-title" className="flex flex-col gap-5">
        <h2 id="event-title" className="text-xl font-bold text-ink">
          Your event
        </h2>
        <SelectField label="Kind of event" name="eventType" required defaultValue="" error={errors.eventType}>
          <option value="" disabled>
            Choose one
          </option>
          {Object.entries(EVENT_TYPES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Date" name="eventDate" type="date" required error={errors.eventDate} />
          <TextField label="Number of guests" name="guests" inputMode="numeric" required maxLength={6} error={errors.guests} />
        </div>
        <TextField label="Where is it?" name="venue" hint="The venue, or the town and postcode." required maxLength={200} error={errors.venue} />
        <TextField label="Budget in pounds (optional)" name="budget" hint="Roughly, for the whole event." inputMode="decimal" maxLength={12} error={errors.budget} />
        <TextField
          label="Allergies and dietary needs (optional)"
          name="dietaryNeeds"
          hint="For example: 6 vegan, halal only, 1 guest with a nut allergy. No names, please."
          multiline
          maxLength={500}
          error={errors.dietaryNeeds}
        />
        <TextField label="Anything else? (optional)" name="message" hint="Dishes you like, or the time you’d want to eat." multiline maxLength={1000} error={errors.message} />
      </Card>
      <Card role="group" aria-labelledby="contact-title" className="flex flex-col gap-5">
        <h2 id="contact-title" className="text-xl font-bold text-ink">
          How can we reach you?
        </h2>
        <TextField label="Name" name="name" autoComplete="name" required maxLength={80} error={errors.name} />
        <TextField
          label="Phone number"
          name="phone"
          type="tel"
          autoComplete="tel"
          hint="We only use your details to answer this enquiry. This is a demo: use 07700 900123."
          required
          maxLength={20}
          error={errors.phone}
        />
        <TextField label="Email" name="email" type="email" autoComplete="email" hint="This is a demo: use demo@example.com." required maxLength={254} error={errors.email} />
      </Card>
      <Button type="submit" size="lg" fullWidth loading={sending} loadingLabel="Sending…">
        Send enquiry
      </Button>
    </form>
  );
}
