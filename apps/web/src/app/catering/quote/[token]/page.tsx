import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AnswerQuote } from "@/components/storefront/AnswerQuote";
import { Card } from "@/components/ui/Card";
import { QuotePriceTable } from "@/components/ui/QuotePriceTable";
import { LoadingState } from "@/components/ui/states";
import { apiRequest } from "@/lib/api";
import { EVENT_TYPES } from "@/lib/catering";
import { calendarDay } from "@/lib/collection-text";
import { formatPence } from "@/lib/money";
import type { PublicQuote, QuoteState } from "@/lib/quotes";
import { TENANT } from "@/lib/storefront";

// The address is the only key to this page: keep it out of search engines and other sites' logs.
export const metadata: Metadata = { title: "Your catering quote", robots: { index: false }, referrer: "no-referrer" };

const NEWS: Record<Exclude<QuoteState, "open">, { title: string; text: string }> = {
  accepted: { title: "You accepted this quote", text: "Thank you. We’ll get in touch about the deposit and the details. You haven’t paid anything yet." },
  declined: { title: "You declined this quote", text: "Would you like something different? Tell the person who sent you the link." },
  expired: { title: "This quote has run out", text: "The last day to answer has passed. Ask the person who sent you the link for a new one." },
  replaced: { title: "There is a newer quote", text: "This one has been replaced. Use the newest link you were sent, or ask for it." },
  closed: { title: "This quote is closed", text: "It can’t be answered any more. If that surprises you, ask the person who sent you the link." },
};

export default function QuotePage({ params }: PageProps<"/catering/quote/[token]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading your quote…" />}>
      <Quote params={params} />
    </Suspense>
  );
}

async function Quote({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await apiRequest<PublicQuote>(`/v1/storefront/${TENANT()}/catering-quotes/${encodeURIComponent(token)}`);
  if (!result.ok) {
    if (result.status === 404 || result.status === 400) notFound();
    throw new Error(result.message);
  }
  const { state, business, reference, quote } = result.data;
  const news = state === "open" ? null : NEWS[state];
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold text-balance text-ink">Your catering quote</h1>
        <p className="mt-2 text-ink-muted">
          From {business} · Enquiry {reference}
          {quote && ` · Quote ${quote.version}`}
        </p>
      </header>
      {news && (
        <div role="status">
          <Card className="flex flex-col gap-2 p-6 text-ink">
            <h2 className="text-xl font-bold">{news.title}</h2>
            <p>{news.text}</p>
          </Card>
        </div>
      )}
      {quote && (
        <>
          <Card className="flex flex-col gap-4 p-6">
            <div className="text-ink">
              <h2 className="text-xl font-bold">{EVENT_TYPES[quote.eventType]}</h2>
              <p>{calendarDay(quote.eventDate)}</p>
              <p className="break-words">{quote.venue}</p>
            </div>
            {quote.message && <p className="break-words whitespace-pre-line text-ink">{quote.message}</p>}
            <QuotePriceTable price={quote} />
          </Card>
          {state === "open" && (
            <>
              <p className="text-ink">
                Please answer by <span className="font-semibold">{calendarDay(quote.validUntil)}</span>. Tell us about allergies and dietary needs again when we talk.
              </p>
              <AnswerQuote token={token} total={formatPence(quote.totalPence)} />
            </>
          )}
        </>
      )}
    </div>
  );
}
