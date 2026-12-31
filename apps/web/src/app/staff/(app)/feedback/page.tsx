import Link from "next/link";
import { Suspense } from "react";
import { HandleFeedbackForm } from "@/components/staff/HandleFeedbackForm";
import { MoreLink, PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Tabs } from "@/components/ui/Tabs";
import { slotDay, slotTime } from "@/lib/collection-text";
import { LOW_RATING, ratingText, ratingTone, type Feedback, type FeedbackPage } from "@/lib/feedback";
import { requireStaff, staffGet, unwrap } from "@/lib/session";
import { runsKitchens } from "@/lib/staff-roles";

type Props = PageProps<"/staff/feedback">;

export default function StaffFeedbackPage(props: Props) {
  return (
    <>
      <PageHeader title="Customer feedback" />
      <Suspense fallback={<LoadingState label="Loading feedback…" rows={4} />}>
        <FeedbackList {...props} />
      </Suspense>
    </>
  );
}

async function FeedbackList({ searchParams }: Props) {
  const { me } = await requireStaff();
  if (!runsKitchens(me.user.role)) return <ErrorState title="Only admins and managers can see customer feedback." />;
  const query = await searchParams;
  const view = query.view === "all" ? "all" : "attention";
  const done = typeof query.done === "string" && /^[0-9A-F]{6}$/.test(query.done) ? query.done : null;
  const cursor = typeof query.cursor === "string" ? `&cursor=${encodeURIComponent(query.cursor)}` : "";
  const { summary, feedback, nextCursor } = unwrap(await staffGet<FeedbackPage>(`/v1/feedback?view=${view}${cursor}`));
  const tabs = [
    { key: "attention", label: `To follow up (${summary.attention})` },
    { key: "all", label: `All (${summary.count})` },
  ];
  return (
    <>
      {done && (
        <p role="status" className="rounded-md bg-success-50 px-4 py-3 font-semibold text-success-700">
          Order {done} is marked as dealt with.
        </p>
      )}
      {summary.average !== null && (
        <p className="text-lg text-ink">
          Average rating <strong className="font-bold">{summary.average.toFixed(1)}</strong> of 5
        </p>
      )}
      <Tabs label="Feedback lists" tabs={tabs.map((t) => ({ href: `/staff/feedback?view=${t.key}`, label: t.label, current: t.key === view }))} />
      {feedback.length === 0 ? (
        <EmptyState title={view === "attention" ? "Nothing to follow up" : "No feedback yet"}>
          {view === "attention" ? `Ratings of ${LOW_RATING} or lower show up here until someone has dealt with them.` : "Customers can rate an order once they have collected it."}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {feedback.map((f) => (
            <li key={f.id}>
              <Item feedback={f} view={view} />
            </li>
          ))}
        </ul>
      )}
      {nextCursor && (
        <MoreLink href={`/staff/feedback?view=${view}&cursor=${nextCursor}`}>
          Older feedback
        </MoreLink>
      )}
    </>
  );
}

function Item({ feedback: f, view }: { feedback: Feedback; view: string }) {
  const when = (iso: string) => `${slotTime(iso, f.order.timeZone)}, ${slotDay(iso, f.order.timeZone)}`;
  return (
    <Card className="flex max-w-3xl flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink">
          <Link href={`/staff/orders/${f.order.id}`} className="inline-flex min-h-11 items-center text-primary-700 underline">
            Order {f.order.reference}
          </Link>
        </h2>
        <Badge tone={ratingTone(f.rating)}>{ratingText(f.rating)}</Badge>
      </div>
      {f.comment ? <p className="whitespace-pre-line break-words text-ink">{f.comment}</p> : <p className="text-ink-muted">No comment</p>}
      <p className="text-sm text-ink-muted">
        {[...f.order.brandNames, f.order.locationName].join(" · ")} · {when(f.createdAt)}
      </p>
      {f.handled ? (
        <div className="mt-2 border-t border-border pt-3 text-ink">
          <p>
            <span className="font-medium">Dealt with</span>
            <span className="text-sm text-ink-muted">
              {" "}
              · {f.handled.by} · {when(f.handled.at)}
            </span>
          </p>
          {f.handled.note && <p className="whitespace-pre-line break-words">{f.handled.note}</p>}
        </div>
      ) : (
        f.rating <= LOW_RATING && <HandleFeedbackForm feedbackId={f.id} view={view} reference={f.order.reference} />
      )}
    </Card>
  );
}
