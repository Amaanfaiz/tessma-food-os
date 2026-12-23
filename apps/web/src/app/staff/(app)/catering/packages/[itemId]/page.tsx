import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CateringItemForm } from "@/components/staff/CateringItemForm";
import { PageHeader } from "@/components/staff/PageHeader";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { ITEM_KINDS, type CateringMenu } from "@/lib/quotes";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function CateringItemPage({ params }: PageProps<"/staff/catering/packages/[itemId]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading…" rows={4} />}>
      <EditItem params={params} />
    </Suspense>
  );
}

async function EditItem({ params }: { params: Promise<{ itemId: string }> }) {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can change catering packages." />;
  const { itemId } = await params;
  const item = unwrap(await staffGet<CateringMenu>("/v1/catering-menu")).items.find((i) => i.id === itemId);
  if (!item) notFound();
  return (
    <>
      <PageHeader title={item.name} back={{ href: "/staff/catering/packages", label: "Packages and prices" }} />
      <p className="text-ink-muted">{ITEM_KINDS[item.kind]}</p>
      <CateringItemForm key={item.id} item={item} />
    </>
  );
}
