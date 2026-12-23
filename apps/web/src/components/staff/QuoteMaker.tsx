"use client";

import { useRef, useState, useTransition } from "react";
import { createQuoteAction, previewQuoteAction, type PreviewResult } from "@/app/staff/quote-actions";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { QuotePriceTable } from "@/components/ui/QuotePriceTable";
import { SelectField } from "@/components/ui/SelectField";
import { TextField } from "@/components/ui/TextField";
import { formatPence } from "@/lib/money";
import type { CateringItem, QuoteChoice } from "@/lib/quotes";

const FAILED = { ok: false as const, message: "That didn’t work just now. Please try again.", fieldErrors: {} };
type Props = {
  enquiryId: string;
  /** The number the next quote gets. */
  version: number;
  /** Only what can be chosen now. */
  items: CateringItem[];
  first: QuoteChoice;
  firstPrice: PreviewResult;
  message: string;
};

/** Makes a quote. Every change asks the API for the price, so staff and customer always see the same sums. */
export function QuoteMaker({ enquiryId, version, items, first, firstPrice, message: firstMessage }: Props) {
  const [open, setOpen] = useState(version === 1);
  const [done, setDone] = useState(false);
  const [choice, setChoice] = useState(first);
  const [message, setMessage] = useState(firstMessage);
  const [priced, setPriced] = useState(firstPrice);
  const [problem, setProblem] = useState<string | null>(null);
  const [pricing, startPricing] = useTransition();
  const [saving, startSaving] = useTransition();
  const newest = useRef(0);
  const errors = priced.ok ? {} : priced.fieldErrors;

  const work = async (next: QuoteChoice) => {
    const turn = ++newest.current;
    const result = await previewQuoteAction(enquiryId, next).catch(() => FAILED);
    if (turn === newest.current) setPriced(result); // a slow older answer is ignored
  };
  const change = (part: Partial<QuoteChoice>) => {
    const next = { ...choice, ...part };
    setChoice(next);
    setProblem(null);
    startPricing(() => work(next));
  };
  const make = () => {
    if (!priced.ok) return;
    const expectedTotalPence = priced.price.totalPence;
    startSaving(async () => {
      const result = await createQuoteAction(enquiryId, { choice, message: message.trim(), version, expectedTotalPence }).catch(() => FAILED);
      if (result.ok) {
        setProblem(null);
        setDone(true);
        return setOpen(false);
      }
      setProblem(Object.values(result.fieldErrors)[0] ?? result.message);
      await work(choice);
    });
  };

  if (!open) {
    return (
      <div className="flex flex-col items-start gap-3">
        {done && (
          <p role="status" className="rounded-md bg-success-50 px-4 py-3 font-semibold text-success-700">
            The quote is ready. Copy its link and send it to the customer.
          </p>
        )}
        <Button
          variant="secondary"
          onClick={() => {
            setDone(false);
            setOpen(true);
            startPricing(() => work(choice)); // prices may have changed since
          }}
        >
          Make a new version…
        </Button>
      </div>
    );
  }
  const extras = items.filter((i) => i.kind !== "package");
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        make();
      }}
    >
      {version > 1 && <p className="text-ink">The link to quote {version - 1} will then say that it was replaced.</p>}
      <div className="grid items-start gap-4 sm:grid-cols-[1fr_8rem]">
        <SelectField label="Package" name="packageId" value={choice.packageId} onChange={(e) => change({ packageId: e.target.value })} error={errors.packageId}>
          {items
            .filter((i) => i.kind === "package")
            .map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}, {formatPence(i.pricePence)} per guest
              </option>
            ))}
        </SelectField>
        <TextField label="Guests" name="guests" inputMode="numeric" maxLength={6} value={choice.guests} onChange={(e) => change({ guests: e.target.value })} error={errors.guests} />
      </div>
      {extras.length > 0 && (
        <fieldset className="flex flex-col">
          <legend className="font-semibold text-ink">Extras</legend>
          {errors.extraIds && <p className="text-sm font-semibold text-danger-700">{errors.extraIds}</p>}
          {extras.map((i) => (
            <Checkbox
              key={i.id}
              label={`${i.name}, ${formatPence(i.pricePence)}${i.kind === "per_guest" ? " per guest" : ""}`}
              checked={choice.extraIds.includes(i.id)}
              onChange={(e) => change({ extraIds: e.target.checked ? [...choice.extraIds, i.id] : choice.extraIds.filter((id) => id !== i.id) })}
            />
          ))}
        </fieldset>
      )}
      <TextField label="Message to the customer (optional)" name="message" hint="They read this with the quote." multiline maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} />
      <div aria-live="polite" aria-busy={pricing} className={pricing ? "opacity-60" : undefined}>
        {priced.ok ? (
          <QuotePriceTable price={priced.price} />
        ) : (
          <p className="text-ink-muted">{Object.keys(priced.fieldErrors).length > 0 ? "The price appears once everything is filled in." : priced.message}</p>
        )}
      </div>
      {problem && (
        <p role="alert" className="rounded-md border border-danger-600/30 bg-danger-50 px-4 py-3 font-semibold text-danger-700">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={!priced.ok || pricing} loading={saving} loadingLabel="Making the quote…">
          Make quote {version}
        </Button>
        {version > 1 && (
          <Button variant="secondary" disabled={saving} onClick={() => setOpen(false)}>
            Keep the last one
          </Button>
        )}
      </div>
    </form>
  );
}
