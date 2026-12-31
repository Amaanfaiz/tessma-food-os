"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { releaseOfferAction, saveOfferAction, stopOfferAction } from "@/app/staff/offer-actions";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormAlert } from "@/components/ui/FormAlert";
import { SelectField } from "@/components/ui/SelectField";
import { TextField } from "@/components/ui/TextField";
import { initialFormState, type FormState } from "@/lib/forms";
import { peopleText } from "@/lib/marketing";
import type { OfferForm as Values } from "@/lib/offers";

type Codes = { id: string; label: string }[];

/** A draft: its words, and when it goes. Words that aren't saved can't go out by mistake. */
export function DraftOffer({ id, initial, codes, people, reach, blocked }: { id: string; initial: Values; codes: Codes; people: number; reach: string; blocked: boolean }) {
  const [unsaved, setUnsaved] = useState(false);
  return (
    <>
      <OfferForm id={id} initial={initial} codes={codes} onUnsaved={setUnsaved} />
      <Card className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-ink">Who gets it, and when</h2>
        {people === 0 ? (
          <p className="text-ink">Nobody has said yes to offers yet, so there is nobody to send this to.</p>
        ) : (
          <>
            <p className="text-ink">Everyone who said yes to offers, once each. Now that is {reach}.</p>
            {unsaved ? <p className="font-semibold text-ink">Save your changes first, then you can send it.</p> : !blocked && <ReleaseOffer id={id} people={people} />}
          </>
        )}
      </Card>
    </>
  );
}

/** The words of an offer, and its code. */
export function OfferForm({ id, initial, codes, onUnsaved }: { /** null = a new one. */ id: string | null; initial: Values; codes: Codes; onUnsaved?: (unsaved: boolean) => void }) {
  const [state, action, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const next = await saveOfferAction(id, prev, formData);
    if (next.status === "saved") onUnsaved?.(false);
    return next;
  }, initialFormState);
  const { fieldErrors: e = {} } = state;
  const v = (state.values as Values | undefined) ?? initial;
  return (
    <form key={state.attempt} action={action} onChange={() => onUnsaved?.(true)} noValidate className="flex max-w-xl flex-col gap-5">
      <FormAlert state={state} />
      <TextField label="Subject of the email" name="subject" required maxLength={80} autoComplete="off" defaultValue={v.subject} error={e.subject} />
      <TextField
        label="Text"
        name="text"
        multiline
        required
        maxLength={300}
        hint="Up to 300 characters. {name}, {business} and {code} are filled in for each customer."
        defaultValue={v.text}
        error={e.text}
      />
      <div className="flex flex-col gap-1">
        <SelectField label="Discount code (optional)" name="discountId" defaultValue={v.discountId} error={e.discountId}>
          <option value="">No code</option>
          {codes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </SelectField>
        <p className="text-sm text-ink-muted">
          Its terms are added to the message by themselves: the discount, kitchens, time of day and last day. You set them on the{" "}
          <Link href="/staff/discounts/new" className="font-semibold text-primary-700 underline">
            discount code
          </Link>
          .
        </p>
      </div>
      <div>
        <Button type="submit" variant={id ? "secondary" : "primary"} loading={pending} loadingLabel="Saving…">
          {id ? "Save changes" : "Save and check it"}
        </Button>
      </div>
    </form>
  );
}

/** Now or later. Now is asked twice: a message that went out can't be taken back. */
export function ReleaseOffer({ id, people }: { id: string; people: number }) {
  const [nowState, sendNow, sending] = useActionState(releaseOfferAction.bind(null, id, true), initialFormState);
  const [planState, plan, planning] = useActionState(releaseOfferAction.bind(null, id, false), initialFormState);
  const [asking, setAsking] = useState(false);
  const busy = sending || planning;
  const { fieldErrors: e = {}, values: v } = planState;
  return (
    <div className="flex flex-col gap-5">
      <FormAlert state={nowState} />
      {asking ? (
        <form action={sendNow} className="flex flex-col gap-3 rounded-md border border-border p-4">
          <p className="text-ink">Send this to {peopleText(people)} now? You can’t take it back. In test mode the messages are written, but not really sent.</p>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={sending} disabled={busy} loadingLabel="Sending…">
              Yes, send it
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setAsking(false)}>
              Not yet
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <Button disabled={busy} onClick={() => setAsking(true)}>
            Send now…
          </Button>
        </div>
      )}
      <form key={planState.attempt} action={plan} noValidate className="flex flex-col gap-3 border-t border-border pt-5">
        <h3 className="font-semibold text-ink">Or plan it</h3>
        <FormAlert state={planState} />
        <div className="grid items-end gap-4 sm:grid-cols-2">
          <TextField label="Day" name="day" type="date" required defaultValue={v?.day} error={e.day} />
          <TextField label="Time" name="time" type="time" required defaultValue={v?.time ?? "17:00"} error={e.time} />
        </div>
        <p className="text-sm text-ink-muted">By the kitchen’s clock. You can stop it until then.</p>
        <div>
          <Button type="submit" variant="secondary" loading={planning} disabled={busy} loadingLabel="Saving…">
            Plan it
          </Button>
        </div>
      </form>
    </div>
  );
}

export function StopOffer({ id }: { id: string }) {
  const [state, action, pending] = useActionState(stopOfferAction.bind(null, id), initialFormState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormAlert state={state} />
      <div>
        <Button type="submit" variant="danger" loading={pending} loadingLabel="Stopping…">
          Stop it
        </Button>
      </div>
    </form>
  );
}
