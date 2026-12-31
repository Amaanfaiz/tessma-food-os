import Link from "next/link";
import { Suspense } from "react";
import { CategoryAddForm } from "@/components/staff/menu/CategoryAddForm";
import { AvailabilityToggle } from "@/components/staff/menu/AvailabilityToggle";
import { ButtonLink, PageHeader } from "@/components/staff/PageHeader";
import { AllergenList } from "@/components/ui/AllergenList";
import { DietLine } from "@/components/ui/DietLine";
import { Badge } from "@/components/ui/Badge";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { Card } from "@/components/ui/Card";
import { EmptyState, LoadingState } from "@/components/ui/states";
import type { Allergen } from "@/lib/allergens";
import type { Diet, Spice } from "@/lib/diets";
import { formatPence, formatPriceDelta } from "@/lib/money";
import { loadBrandMenu } from "@/lib/menu-data";

export default function MenuPage({ params }: PageProps<"/staff/brands/[brandId]/menu">) {
  return (
    <Suspense fallback={<LoadingState label="Loading menu…" rows={4} />}>
      <MenuAdmin params={params} />
    </Suspense>
  );
}

async function MenuAdmin({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  const { isAdmin, isManager, brand, menu, taxRates } = await loadBrandMenu(brandId);
  const rateName = new Map(taxRates.map((r) => [r.id, `${r.rateBps / 100}% VAT`]));
  const base = `/staff/brands/${brand.id}/menu`;
  const productCount = menu.categories.reduce((n, c) => n + c.products.length, 0);

  return (
    <BrandTheme color={brand.primaryColor} className="flex flex-col gap-8">
      <PageHeader title={`${brand.name} menu`} back={{ href: `/staff/brands/${brand.id}`, label: brand.name }}>
        {isAdmin && menu.categories.length > 0 && <ButtonLink href={`${base}/products/new`}>New product</ButtonLink>}
      </PageHeader>
      {!isAdmin && (
        <p className="text-ink-muted">
          You can view the menu. Only admins can change it.
          {isManager && (
            <>
              {" "}
              For your own kitchen, go to{" "}
              <Link href="/staff/dishes" className="font-semibold text-primary-700 underline">
                Sold out and prices
              </Link>
              .
            </>
          )}
        </p>
      )}

      <section aria-labelledby="products-heading" className="flex flex-col gap-4">
        <h2 id="products-heading" className="text-xl font-bold text-ink">
          Products <span className="font-normal text-ink-muted">({productCount})</span>
        </h2>
        {menu.categories.length === 0 && (
          <EmptyState title="No categories yet">{isAdmin ? "Add a category, then its products." : "An admin can build this menu."}</EmptyState>
        )}
        {menu.categories.map((category) => (
          <section key={category.id} aria-labelledby={`cat-${category.id}`} className="flex flex-col gap-2">
            <h3 id={`cat-${category.id}`} className="flex items-center gap-2 text-lg font-semibold text-ink">
              <span aria-hidden="true" className="inline-block h-5 w-1.5 rounded-full bg-accent" />
              {category.name}
            </h3>
            {category.products.length === 0 ? (
              <p className="text-ink-muted">No products in this category.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {category.products.map((p) => (
                  <li key={p.id}>
                    <Card className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-60 flex-1 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {isAdmin ? (
                            <Link href={`${base}/products/${p.id}`} className="font-semibold text-primary-700 underline">
                              {p.name}
                            </Link>
                          ) : (
                            <span className="font-semibold text-ink">{p.name}</span>
                          )}
                          {!p.isAvailable && <Badge tone="warning">Sold out</Badge>}
                        </div>
                        <p className="text-sm text-ink-muted">
                          {formatPence(p.pricePence)} · {rateName.get(p.taxRateId) ?? "VAT"}
                        </p>
                        <DietLine diets={p.diets as Diet[]} spice={p.spice as Spice[]} />
                        <AllergenList allergens={p.allergens as Allergen[]} />
                      </div>
                      {isAdmin && <AvailabilityToggle productId={p.id} productName={p.name} isAvailable={p.isAvailable} />}
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
        {isAdmin && (
          <Card>
            <CategoryAddForm brandId={brand.id} />
          </Card>
        )}
      </section>

      <section aria-labelledby="groups-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="groups-heading" className="text-xl font-bold text-ink">
            Option groups
          </h2>
          {isAdmin && <ButtonLink href={`${base}/option-groups/new`}>New option group</ButtonLink>}
        </div>
        <p className="text-ink-muted">Sizes, dips and extras that customers choose, with any extra cost.</p>
        {menu.modifierGroups.length === 0 ? (
          <EmptyState title="No option groups yet" />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {menu.modifierGroups.map((g) => (
              <li key={g.id}>
                <Card className="flex h-full flex-col gap-1">
                  {isAdmin ? (
                    <Link href={`${base}/option-groups/${g.id}`} className="font-semibold text-primary-700 underline">
                      {g.name}
                    </Link>
                  ) : (
                    <span className="font-semibold text-ink">{g.name}</span>
                  )}
                  <p className="text-sm text-ink-muted">{choiceRule(g.minSelect, g.maxSelect)}</p>
                  <p className="text-sm text-ink">
                    {g.modifiers.map((m) => `${m.name}${m.isAvailable ? "" : " (off)"} ${formatPriceDelta(m.priceDeltaPence)}`.trim()).join(", ") ||
                      "No options yet"}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </BrandTheme>
  );
}

function choiceRule(min: number, max: number): string {
  if (min === 1 && max === 1) return "Required: pick 1";
  if (min === 0) return `Optional: up to ${max}`;
  return `Pick ${min === max ? min : `${min} to ${max}`}`;
}
