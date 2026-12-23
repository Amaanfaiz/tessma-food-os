import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/staff/PageHeader";
import { Button } from "@/components/ui/Button";
import { SelectField } from "@/components/ui/SelectField";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { actionText, AREAS, details, type ActivityPage } from "@/lib/activity";
import type { Location, StaffAccount } from "@/lib/api";
import { slotDay, slotTime } from "@/lib/collection-text";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

type Props = PageProps<"/staff/activity">;

export default function ActivityLogPage(props: Props) {
  return (
    <>
      <PageHeader title="Activity log" />
      <Suspense fallback={<LoadingState label="Loading the activity log…" rows={6} />}>
        <Activity {...props} />
      </Suspense>
    </>
  );
}

async function Activity({ searchParams }: Props) {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can see the activity log." />;
  const query = await searchParams;
  const [staffResult, locations] = await Promise.all([staffGet<StaffAccount[]>("/v1/staff"), staffGet<Location[]>("/v1/locations")]);
  const staff = unwrap(staffResult);
  const area = AREAS.find((a) => a.key === query.area) ?? AREAS[0];
  const person = staff.find((s) => s.id === query.person); // unknown: everyone
  const filters = `area=${area.key}${person ? `&person=${person.id}` : ""}`;
  const cursor = typeof query.cursor === "string" ? `&cursor=${encodeURIComponent(query.cursor)}` : "";
  const { events, nextCursor } = unwrap(
    await staffGet<ActivityPage>(`/v1/audit-events?area=${area.key}${person ? `&actorId=${person.id}` : ""}${cursor}`),
  );
  const timeZone = unwrap(locations)[0]?.timeZone ?? "Europe/London";
  return (
    <>
      <form key={filters} action="/staff/activity" className="grid max-w-3xl items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
        <SelectField label="What" name="area" defaultValue={area.key}>
          {AREAS.map((a) => (
            <option key={a.key} value={a.key}>
              {a.label}
            </option>
          ))}
        </SelectField>
        <SelectField label="Who" name="person" defaultValue={person?.id ?? ""}>
          <option value="">Everyone</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </SelectField>
        <Button type="submit" variant="secondary">
          Show
        </Button>
      </form>
      {events.length === 0 ? (
        <EmptyState title="Nothing here">Nobody has done this yet, or not with these filters.</EmptyState>
      ) : (
        <ol aria-label="Activity, newest first" className="divide-y divide-border rounded-lg border border-border bg-surface">
          {events.map((e) => {
            const saved = details(e.changes);
            return (
              <li key={e.id} className="flex flex-col gap-1 px-4 py-3">
                <p className="break-words text-ink">
                  {actionText(e.action)} {e.subject && <strong className="font-semibold">{e.subject}</strong>}
                </p>
                {saved.length > 0 && (
                  <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink">
                    {saved.map((d) => (
                      <div key={d.label} className="min-w-0 break-words">
                        <dt className="inline text-ink-muted">{d.label}:</dt> <dd className="inline">{d.text}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <p className="text-sm text-ink-muted">
                  {e.by} · {slotTime(e.at, timeZone)}, {slotDay(e.at, timeZone)}
                </p>
              </li>
            );
          })}
        </ol>
      )}
      {nextCursor && (
        <Link href={`/staff/activity?${filters}&cursor=${nextCursor}`} className="inline-flex min-h-11 items-center self-start font-semibold text-primary-700 underline">
          Older activity
        </Link>
      )}
      <p className="text-sm text-ink-muted">Under each change are the values that were saved, not what they were before. Names are the ones used today.</p>
    </>
  );
}
