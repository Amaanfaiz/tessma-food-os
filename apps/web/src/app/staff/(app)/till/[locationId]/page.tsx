import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/staff/PageHeader";
import { TillScreen } from "@/components/till/TillScreen";
import { LoadingState } from "@/components/ui/states";
import { staffGet, unwrap } from "@/lib/session";
import type { TillMenu } from "@/lib/till";

type Props = PageProps<"/staff/till/[locationId]">;

export default function TillPage(props: Props) {
  return (
    <Suspense fallback={<LoadingState label="Loading the menu…" rows={4} />}>
      <Till {...props} />
    </Suspense>
  );
}

async function Till({ params }: Props) {
  const { locationId } = await params;
  const result = await staffGet<TillMenu>(`/v1/locations/${encodeURIComponent(locationId)}/till/menu`);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const { location, menus } = unwrap(result);
  return (
    <>
      <PageHeader title={`Till · ${location.name}`} />
      <TillScreen key={location.id} locationId={location.id} menus={menus} />
    </>
  );
}
