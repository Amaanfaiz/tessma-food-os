import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BrandForm } from "@/components/staff/BrandForm";
import { ButtonLink, PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { LoadingState } from "@/components/ui/states";
import type { Brand } from "@/lib/api";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function BrandPage({ params }: PageProps<"/staff/brands/[brandId]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading brand…" rows={4} />}>
      <BrandDetail params={params} />
    </Suspense>
  );
}

async function BrandDetail({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  const { me } = await requireStaff();
  const result = await staffGet<Brand>(`/v1/brands/${encodeURIComponent(brandId)}`);
  // Missing, malformed and other tenants' ids all look the same: not found.
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const brand = unwrap(result);
  return (
    <>
      <PageHeader title={brand.name} back={{ href: "/staff/brands", label: "Brands" }}>
        <div className="flex items-center gap-3">
          {!brand.isActive && <Badge tone="warning">Inactive</Badge>}
          <ButtonLink href={`/staff/brands/${brand.id}/menu`}>Menu</ButtonLink>
        </div>
      </PageHeader>
      {me.user.role === "admin" ? (
        <BrandForm brand={brand} companies={[]} />
      ) : (
        <BrandTheme color={brand.primaryColor} className="flex flex-col gap-2">
          <p className="text-ink">{brand.description || "No description."}</p>
          <p>
            <span className="rounded-md bg-accent px-3 py-1 font-semibold text-on-accent">{brand.primaryColor}</span>
          </p>
          <p className="text-sm text-ink-muted">Only admins can change brands.</p>
        </BrandTheme>
      )}
    </>
  );
}
