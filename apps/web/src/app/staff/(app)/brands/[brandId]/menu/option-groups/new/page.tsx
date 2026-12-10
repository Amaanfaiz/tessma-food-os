import { Suspense } from "react";
import { ModifierGroupForm } from "@/components/staff/menu/ModifierForms";
import { PageHeader } from "@/components/staff/PageHeader";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { loadBrandMenu } from "@/lib/menu-data";

export default function NewOptionGroupPage({ params }: PageProps<"/staff/brands/[brandId]/menu/option-groups/new">) {
  return (
    <Suspense fallback={<LoadingState label="Loading form…" rows={3} />}>
      <NewOptionGroup params={params} />
    </Suspense>
  );
}

async function NewOptionGroup({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  const { isAdmin, brand } = await loadBrandMenu(brandId);
  if (!isAdmin) return <ErrorState title="Only admins can add option groups." />;
  return (
    <>
      <PageHeader title="New option group" back={{ href: `/staff/brands/${brand.id}/menu`, label: `${brand.name} menu` }} />
      <p className="text-ink-muted">Create the group, then add its options (for example Regular and Large).</p>
      <ModifierGroupForm brandId={brand.id} />
    </>
  );
}
