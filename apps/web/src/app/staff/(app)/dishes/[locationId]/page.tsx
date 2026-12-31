import { Suspense } from "react";
import { KitchenDishRow } from "@/components/staff/KitchenDishRow";
import { PageHeader } from "@/components/staff/PageHeader";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { Tabs } from "@/components/ui/Tabs";
import type { KitchenDishes } from "@/lib/kitchen-dishes";
import { found } from "@/lib/menu-data";
import { requireStaff, staffGet } from "@/lib/session";
import { runsKitchens } from "@/lib/staff-roles";

type Props = PageProps<"/staff/dishes/[locationId]">;

export default function KitchenDishesPage(props: Props) {
  return (
    <Suspense fallback={<LoadingState label="Loading dishes…" rows={4} />}>
      <Dishes {...props} />
    </Suspense>
  );
}

async function Dishes({ params, searchParams }: Props) {
  const { me } = await requireStaff({ brandManagers: true });
  const isBrandManager = me.user.role === "brand_manager";
  if (!runsKitchens(me.user.role) && !isBrandManager) return <EmptyState title="Only admins and managers can change dishes and prices." />;
  const [{ locationId }, { brand }] = await Promise.all([params, searchParams]);
  const id = encodeURIComponent(locationId);
  const query = typeof brand === "string" ? `?brandId=${encodeURIComponent(brand)}` : "";
  const { kitchen, brands, brandId, categories } = found(await staffGet<KitchenDishes>(`/v1/locations/${id}/dishes${query}`, { brandManagers: true }));
  const isAdmin = me.user.role === "admin";
  return (
    <>
      <PageHeader title={me.looksAfter ? `${me.looksAfter.brand.name} · ${kitchen.name}` : `Dishes · ${kitchen.name}`} back={isAdmin ? { href: "/staff/dishes", label: "Sold out and prices" } : undefined} />
      <p className="text-ink-muted">{isBrandManager ? "Customers see at once what you mark sold out. The kitchen’s manager looks after the prices." : "What you change here is only for this kitchen."}</p>
      {brands.length > 1 && <Tabs label="Brands" tabs={brands.map((b) => ({ href: `/staff/dishes/${kitchen.id}?brand=${b.id}`, label: b.name, current: b.id === brandId }))} />}
      {categories.length === 0 && <EmptyState title="No dishes here yet">{brandId ? "This brand has no dishes." : isBrandManager ? "Your brand doesn’t sell from this kitchen now. Ask the kitchen’s manager." : "No brand trades from this kitchen."}</EmptyState>}
      {categories.map((c) => (
        <section key={c.id} aria-labelledby={`cat-${c.id}`} className="flex flex-col gap-2">
          <h2 id={`cat-${c.id}`} className="text-lg font-semibold text-ink">
            {c.name}
          </h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface shadow-card">
              {c.dishes.map((d) => (
                <li key={d.id}>
                  <KitchenDishRow locationId={kitchen.id} dish={d} pricing={isAdmin ? "set" : isBrandManager ? "view" : "ask"} />
                </li>
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}
