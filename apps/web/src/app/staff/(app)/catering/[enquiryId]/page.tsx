import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { EnquiryUpdateForm } from "@/components/staff/EnquiryUpdateForm";
import { CopyLink } from "@/components/staff/CopyLink";
import { PageHeader } from "@/components/staff/PageHeader";
import { QuoteMaker } from "@/components/staff/QuoteMaker";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { QuotePriceTable } from "@/components/ui/QuotePriceTable";
import { ErrorState, LoadingState } from "@/components/ui/states";
import type { Location } from "@/lib/api";
import { ENQUIRY_STATUS, EVENT_TYPES, type EnquiryDetail } from "@/lib/catering";
import { calendarDay, slotDay, slotTime } from "@/lib/collection-text";
import { formatPence } from "@/lib/money";
import { firstChoice, QUOTE_STATE, type CateringMenu, type Quote } from "@/lib/quotes";
import { previewQuoteAction } from "@/app/staff/quote-actions";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function EnquiryPage({ params }: PageProps<"/staff/catering/[enquiryId]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading enquiry…" rows={4} />}>
      <Enquiry params={params} />
    </Suspense>
  );
}

const LINK = "font-semibold text-primary-700 underline";

async function Enquiry({ params }: { params: Promise<{ enquiryId: string }> }) {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can see catering enquiries." />;
  const { enquiryId } = await params;
  const [result, locations] = await Promise.all([
    staffGet<EnquiryDetail>(`/v1/catering-enquiries/${encodeURIComponent(enquiryId)}`),
    staffGet<Location[]>("/v1/locations"),
  ]);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const enquiry = unwrap(result);
  const timeZone = unwrap(locations)[0]?.timeZone ?? "Europe/London";
  const when = (iso: string) => `${slotTime(iso, timeZone)}, ${slotDay(iso, timeZone)}`;
  const status = ENQUIRY_STATUS[enquiry.status];
  const event: [string, ReactNode][] = [
    ["Event", EVENT_TYPES[enquiry.eventType]],
    ["Date", calendarDay(enquiry.eventDate)],
    ["Guests", enquiry.guests.toLocaleString("en-GB")],
    ["Where", enquiry.venue],
    ["Budget", enquiry.budgetPence === null ? "Not given" : formatPence(enquiry.budgetPence)],
    ["Dietary needs", enquiry.dietaryNeeds || "None given: ask"],
    ["Message", enquiry.message || "None"],
  ];
  const customer: [string, ReactNode][] = [
    ["Name", enquiry.customerName],
    ["Phone", <a key="tel" href={`tel:${enquiry.customerPhone}`} className={LINK}>{enquiry.customerPhone}</a>],
    ["Email", <a key="mail" href={`mailto:${enquiry.customerEmail}`} className={LINK}>{enquiry.customerEmail}</a>],
    ["Received", when(enquiry.createdAt)],
  ];
  return (
    <>
      <PageHeader title={`Enquiry ${enquiry.reference}`} back={{ href: "/staff/catering", label: "Catering enquiries" }}>
        <Badge tone={status.tone}>{status.label}</Badge>
      </PageHeader>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <h2 className="text-xl font-bold text-ink">The event</h2>
          <Facts facts={event} />
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-xl font-bold text-ink">Customer</h2>
          <Facts facts={customer} />
        </Card>
        <Card className="flex flex-col gap-4 lg:col-span-2">
          <h2 className="text-xl font-bold text-ink">Quote</h2>
          <Quotes enquiry={enquiry} when={when} />
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-xl font-bold text-ink">Add an update</h2>
          <EnquiryUpdateForm enquiryId={enquiry.id} status={enquiry.status} />
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-xl font-bold text-ink">History</h2>
          {enquiry.history.length === 0 ? (
            <p className="text-ink-muted">Nobody has followed this up yet.</p>
          ) : (
            <ol className="flex flex-col divide-y divide-border text-ink">
              {enquiry.history.map((h, i) => (
                <li key={i} className="py-2">
                  <p>
                    <span className="font-medium">{ENQUIRY_STATUS[h.status].label}</span>
                    <span className="text-sm text-ink-muted">
                      {" "}
                      · {h.by ?? "The customer"} · {when(h.at)}
                    </span>
                  </p>
                  {h.note && <p className="whitespace-pre-line break-words">{h.note}</p>}
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}

async function Quotes({ enquiry, when }: { enquiry: EnquiryDetail; when: (iso: string) => string }) {
  const { quotes, status, id } = enquiry;
  const [newest, ...older] = quotes;
  const canQuote = (status === "new" || status === "contacted") && !quotes.some((q) => q.state === "accepted");
  return (
    <>
      {newest && <QuoteCard quote={newest} when={when} />}
      {older.length > 0 && (
        <p className="text-sm text-ink-muted">Earlier: {older.map((q) => `quote ${q.version} (${formatPence(q.totalPence)})`).join(", ")}</p>
      )}
      {canQuote ? <NewQuote enquiry={enquiry} key={id} /> : !newest && <p className="text-ink-muted">This enquiry is finished. Set it to Contacted to make a quote.</p>}
    </>
  );
}

async function NewQuote({ enquiry: { id, guests, quotes } }: { enquiry: EnquiryDetail }) {
  const { items } = unwrap(await staffGet<CateringMenu>("/v1/catering-menu"));
  const on = items.filter((i) => i.isActive);
  if (!on.some((i) => i.kind === "package")) {
    return (
      <p className="text-ink">
        There are no packages to choose from.{" "}
        <Link href="/staff/catering/packages" className={LINK}>
          Add one first
        </Link>
      </p>
    );
  }
  const first = firstChoice(on, guests, quotes[0]);
  return (
    <QuoteMaker enquiryId={id} version={(quotes[0]?.version ?? 0) + 1} items={on} first={first} firstPrice={await previewQuoteAction(id, first)} message={quotes[0]?.message ?? ""} />
  );
}

function QuoteCard({ quote, when }: { quote: Quote; when: (iso: string) => string }) {
  const { state, version, token } = quote;
  const path = `/catering/quote/${token}`;
  return (
    <section aria-labelledby="quote-title" className="grid gap-x-8 gap-y-4 rounded-md border border-border p-4 lg:grid-cols-2">
      <div className="flex flex-col items-start gap-3 text-ink">
        <div className="flex flex-wrap items-center gap-3">
          <h3 id="quote-title" className="text-lg font-semibold">
            Quote {version}
          </h3>
          <Badge tone={QUOTE_STATE[state].tone}>{QUOTE_STATE[state].label}</Badge>
        </div>
        <p className="text-sm text-ink-muted">
          Made by {quote.by}, {when(quote.createdAt)}.{" "}
          {quote.answeredAt ? `Answered ${when(quote.answeredAt)}.` : `To be answered by ${calendarDay(quote.validUntil)}.`}
        </p>
        {quote.message && <p className="whitespace-pre-line break-words">“{quote.message}”</p>}
        {state === "open" && (
          <>
            <CopyLink path={path} label="Copy the customer’s link" />
            <p className="text-sm text-ink-muted">We don’t send it for you. Anyone with this link can read and answer the quote.</p>
          </>
        )}
        <Link href={path} prefetch={false} className={`inline-flex min-h-11 items-center ${LINK}`}>
          See what the customer sees
        </Link>
      </div>
      <QuotePriceTable price={quote} />
    </section>
  );
}

function Facts({ facts }: { facts: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-ink">
      {facts.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-muted">{label}</dt>
          <dd className="min-w-0 whitespace-pre-line break-words font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
