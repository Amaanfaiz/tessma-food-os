import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ModifierForm, ModifierGroupForm } from "@/components/staff/menu/ModifierForms";
import { PageHeader } from "@/components/staff/PageHeader";
import { Card } from "@/components/ui/Card";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { loadBrandMenu } from "@/lib/menu-data";

export default function OptionGroupPage({ params }: PageProps<"/staff/brands/[brandId]/menu/option-groups/[groupId]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading option group…" rows={4} />}>
      <EditOptionGroup params={params} />
    </Suspense>
  );
}

async function EditOptionGroup({ params }: { params: Promise<{ brandId: string; groupId: string }> }) {
  const { brandId, groupId } = await params;
  const { isAdmin, brand, menu } = await loadBrandMenu(brandId);
  const group = menu.modifierGroups.find((g) => g.id === groupId);
  if (!group) notFound();
  if (!isAdmin) return <ErrorState title="Only admins can change option groups." />;
  return (
    <>
      <PageHeader title={group.name} back={{ href: `/staff/brands/${brand.id}/menu`, label: `${brand.name} menu` }} />
      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="group-heading" className="flex flex-col gap-4">
          <h2 id="group-heading" className="text-xl font-bold text-ink">
            Group
          </h2>
          <ModifierGroupForm brandId={brand.id} group={group} />
        </section>
        <section aria-labelledby="options-heading" className="flex flex-col gap-4">
          <h2 id="options-heading" className="text-xl font-bold text-ink">
            Options
          </h2>
          {group.modifiers.length === 0 && <p className="text-ink-muted">No options yet: add the first one below.</p>}
          <ul className="flex flex-col gap-3">
            {group.modifiers.map((m) => (
              <li key={m.id}>
                <Card>
                  <ModifierForm groupId={group.id} modifier={m} />
                </Card>
              </li>
            ))}
          </ul>
          <Card className="border-dashed">
            <ModifierForm groupId={group.id} />
          </Card>
        </section>
      </div>
    </>
  );
}
