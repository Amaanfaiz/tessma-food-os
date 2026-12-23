import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink, PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { cx } from "@/components/ui/cx";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { ENQUIRY_STATUS, EVENT_TYPES, type EnquiryPage } from "@/lib/catering";
import { calendarDay } from "@/lib/collection-text";
import { formatPence } from "@/lib/money";
import { QUOTE_STATE } from "@/lib/quotes";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

const VIEWS = [
  { key: "open", label: "To follow up", empty: "No enquiries to follow up" },
  { key: "closed", label: "Finished", empty: "No finished enquiries yet" },
] as const;

type Props = PageProps<"/staff/catering">;

export default function CateringListPage(props: Props) {
  return (
    <>
      <PageHeader title="Catering enquiries">
        <ButtonLink href="/staff/catering/packages">Packages and prices</ButtonLink>
      </PageHeader>
      <Suspense fallback={<LoadingState label="Loading enquiries…" rows={4} />}>
        <Enquiries {...props} />
      </Suspense>
    </>
  );
}

async function Enquiries({ searchParams }: Props) {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can see catering enquiries." />;
  const query = await searchParams;
  const view = VIEWS.find((v) => v.key === query.view) ?? VIEWS[0];
  const cursor = typeof query.cursor === "string" ? `&cursor=${encodeURIComponent(query.cursor)}` : "";
  const { enquiries, nextCursor } = unwrap(await staffGet<EnquiryPage>(`/v1/catering-enquiries?view=${view.key}${cursor}`));
  return (
    <>
      <nav aria-label="Enquiry lists">
        <ul className="flex flex-wrap gap-2">
          {VIEWS.map((v) => (
            <li key={v.key}>
              <Link
                href={`/staff/catering?view=${v.key}`}
                aria-current={v.key === view.key ? "page" : undefined}
                className={cx(
                  "inline-flex min-h-11 items-center rounded-md border px-4 font-semibold",
                  v.key === view.key ? "border-primary-600 bg-primary-50 text-primary-700" : "border-border-strong bg-surface text-ink hover:bg-canvas",
                )}
              >
                {v.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {enquiries.length === 0 ? (
        <EmptyState title={view.empty} />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-ink">
            <caption className="sr-only">{view.label}</caption>
            <thead className="border-b border-border text-sm text-ink-muted">
              <tr>
                {["Enquiry", "Status", "Event", "Guests", "Quote", "Customer"].map((h) => (
                  <th key={h} scope="col" className={cx("px-4 py-3 font-semibold", h === "Guests" && "text-right")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {enquiries.map((e) => (
                <tr key={e.id} className="border-b border-border align-top last:border-0">
                  <th scope="row" className="px-4 py-2 font-semibold">
                    <Link href={`/staff/catering/${e.id}`} className="inline-flex min-h-11 items-center text-primary-700 underline">
                      {e.reference}
                    </Link>
                  </th>
                  <td className="px-4 py-4">
                    <Badge tone={ENQUIRY_STATUS[e.status].tone}>{ENQUIRY_STATUS[e.status].label}</Badge>
                  </td>
                  <td className="px-4 py-4">
                    <span className="font-semibold">{calendarDay(e.eventDate)}</span>
                    <span className="block text-sm text-ink-muted">{EVENT_TYPES[e.eventType]}</span>
                  </td>
                  <td className="px-4 py-4 text-right tabular-nums">{e.guests.toLocaleString("en-GB")}</td>
                  <td className="px-4 py-4">
                    {e.quote ? (
                      <>
                        <span className="font-semibold tabular-nums">{formatPence(e.quote.totalPence)}</span>
                        <span className="block text-sm text-ink-muted">{QUOTE_STATE[e.quote.state].label}</span>
                      </>
                    ) : (
                      "None yet"
                    )}
                  </td>
                  <td className="px-4 py-4">{e.customerName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {nextCursor && (
        <Link href={`/staff/catering?view=${view.key}&cursor=${nextCursor}`} className="inline-flex min-h-11 items-center self-start font-semibold text-primary-700 underline">
          More enquiries
        </Link>
      )}
    </>
  );
}
