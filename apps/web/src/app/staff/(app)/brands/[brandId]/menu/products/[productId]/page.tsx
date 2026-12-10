import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductForm } from "@/components/staff/menu/ProductForm";
import { PageHeader } from "@/components/staff/PageHeader";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { loadBrandMenu } from "@/lib/menu-data";

export default function ProductPage({ params }: PageProps<"/staff/brands/[brandId]/menu/products/[productId]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading product…" rows={5} />}>
      <EditProduct params={params} />
    </Suspense>
  );
}

async function EditProduct({ params }: { params: Promise<{ brandId: string; productId: string }> }) {
  const { brandId, productId } = await params;
  const { isAdmin, brand, menu, taxRates } = await loadBrandMenu(brandId);
  // Only products of this brand: an id from another brand (or tenant) is not found here.
  const product = menu.categories.flatMap((c) => c.products).find((p) => p.id === productId);
  if (!product) notFound();
  if (!isAdmin) return <ErrorState title="Only admins can change products." />;
  return (
    <>
      <PageHeader title={product.name} back={{ href: `/staff/brands/${brand.id}/menu`, label: `${brand.name} menu` }} />
      <ProductForm brandId={brand.id} product={product} categories={menu.categories} taxRates={taxRates} modifierGroups={menu.modifierGroups} />
    </>
  );
}
