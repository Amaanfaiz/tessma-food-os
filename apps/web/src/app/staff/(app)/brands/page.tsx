import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink, PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { EmptyState, LoadingState } from "@/components/ui/states";
import type { Brand } from "@/lib/api";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function BrandsPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading brands…" />}>
      <Brands />
    </Suspense>
  );
}

async function Brands() {
  const { me } = await requireStaff();
  const brands = unwrap(await staffGet<Brand[]>("/v1/brands"));
  const isAdmin = me.user.role === "admin";
  return (
    <>
      <PageHeader title="Brands">{isAdmin && <ButtonLink href="/staff/brands/new">New brand</ButtonLink>}</PageHeader>
      {brands.length === 0 ? (
        <EmptyState title="No brands yet">{isAdmin ? "Create the first brand." : "An admin can add brands."}</EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {brands.map((brand) => (
            <li key={brand.id}>
              <BrandTheme color={brand.primaryColor} className="flex h-full overflow-hidden rounded-lg border border-border bg-surface shadow-card">
                <span aria-hidden="true" className="w-2 shrink-0 bg-accent" />
                <div className="flex flex-1 flex-col gap-1 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Link href={`/staff/brands/${brand.id}`} className="text-lg font-semibold text-ink underline-offset-4 hover:underline">
                      {brand.name}
                    </Link>
                    {!brand.isActive && <Badge tone="warning">Inactive</Badge>}
                  </div>
                  <p className="text-ink-muted">{brand.description || "No description."}</p>
                  <p className="font-mono text-sm text-ink-muted">/{brand.slug}</p>
                </div>
              </BrandTheme>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
