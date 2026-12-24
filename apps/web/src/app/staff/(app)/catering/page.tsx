import { Suspense } from "react";
import { ButtonLink, MoreLink, PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Cell, DataRow, DataTable } from "@/components/ui/DataTable";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Tabs } from "@/components/ui/Tabs";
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
      <Tabs label="Enquiry lists" tabs={VIEWS.map((v) => ({ href: `/staff/catering?view=${v.key}`, label: v.label, current: v.key === view.key }))} />
      {enquiries.length === 0 ? (
        <EmptyState title={view.empty} />
      ) : (
        <DataTable
          caption={view.label}
          columns={[{ label: "Enquiry" }, { label: "Status" }, { label: "Event" }, { label: "Guests", right: true }, { label: "Quote" }, { label: "Customer" }]}
        >
          {enquiries.map((e) => (
            <DataRow key={e.id} href={`/staff/catering/${e.id}`} title={e.reference}>
              <Cell>
                <Badge tone={ENQUIRY_STATUS[e.status].tone}>{ENQUIRY_STATUS[e.status].label}</Badge>
              </Cell>
              <Cell>
                <span className="font-semibold">{calendarDay(e.eventDate)}</span>
                <span className="block text-sm text-ink-muted">{EVENT_TYPES[e.eventType]}</span>
              </Cell>
              <Cell right>{e.guests.toLocaleString("en-GB")}</Cell>
              <Cell>
                {e.quote ? (
                  <>
                    <span className="font-semibold tabular-nums">{formatPence(e.quote.totalPence)}</span>
                    <span className="block text-sm text-ink-muted">{QUOTE_STATE[e.quote.state].label}</span>
                  </>
                ) : (
                  "None yet"
                )}
              </Cell>
              <Cell>{e.customerName}</Cell>
            </DataRow>
          ))}
        </DataTable>
      )}
      {nextCursor && (
        <MoreLink href={`/staff/catering?view=${view.key}&cursor=${nextCursor}`}>
          More enquiries
        </MoreLink>
      )}
    </>
  );
}
