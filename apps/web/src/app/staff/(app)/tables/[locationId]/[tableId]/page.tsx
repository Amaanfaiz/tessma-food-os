import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/staff/AutoRefresh";
import { PageHeader } from "@/components/staff/PageHeader";
import { TableScreen } from "@/components/tables/TableScreen";
import { ForgetOnLeave } from "@/components/ui/ForgetOnLeave";
import { LoadingState } from "@/components/ui/states";
import { staffGet, unwrap } from "@/lib/session";
import { sittingFor, type TableDetail } from "@/lib/tables";
import type { TillMenu } from "@/lib/till";

type Props = PageProps<"/staff/tables/[locationId]/[tableId]">;

export default function TablePage(props: Props) {
  return (
    <Suspense fallback={<LoadingState label="Loading the table…" rows={4} />}>
      <OneTable {...props} />
    </Suspense>
  );
}

async function OneTable({ params }: Props) {
  const { locationId, tableId } = await params;
  const kitchen = `/v1/locations/${encodeURIComponent(locationId)}`;
  const [result, menuResult] = await Promise.all([staffGet<TableDetail>(`${kitchen}/tables/${encodeURIComponent(tableId)}`), staffGet<TillMenu>(`${kitchen}/till/menu`)]);
  for (const r of [result, menuResult]) if (!r.ok && (r.status === 404 || r.status === 400)) notFound();
  const detail = unwrap(result);
  const { menus } = unwrap(menuResult);
  const { table, location, bill, now } = detail;
  return (
    <>
      <PageHeader title={`Table ${table.label}`} back={{ href: `/staff/tables/${location.id}`, label: "All tables" }}>
        <p className="text-lg text-ink">
          {bill ? `In use · ${sittingFor(bill.openedAt, now)}` : "Free"} · {table.seats} {table.seats === 1 ? "seat" : "seats"}
        </p>
      </PageHeader>
      <AutoRefresh />
      {/* Next.js keeps left pages alive: without this, "Table 4 is free" would still be there for the next guests. */}
      <ForgetOnLeave>
        <TableScreen key={table.id} detail={detail} menus={menus} />
      </ForgetOnLeave>
    </>
  );
}
