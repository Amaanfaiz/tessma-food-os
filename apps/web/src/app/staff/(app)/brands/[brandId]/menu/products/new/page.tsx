import { Suspense } from "react";
import { ProductForm } from "@/components/staff/menu/ProductForm";
import { PageHeader } from "@/components/staff/PageHeader";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { loadBrandMenu } from "@/lib/menu-data";

export default function NewProductPage({ params }: PageProps<"/staff/brands/[brandId]/menu/products/new">) {
  return (
    <Suspense fallback={<LoadingState label="Loading form…" rows={5} />}>
      <NewProduct params={params} />
    </Suspense>
  );
}

async function NewProduct({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  const { isAdmin, brand, menu, taxRates } = await loadBrandMenu(brandId);
  const back = { href: `/staff/brands/${brand.id}/menu`, label: `${brand.name} menu` };
  if (!isAdmin) return <ErrorState title="Only admins can add products." />;
  return (
    <>
      <PageHeader title="New product" back={back} />
      {menu.categories.length === 0 ? (
        <ErrorState title="Add a category first." />
      ) : (
        <ProductForm brandId={brand.id} categories={menu.categories} taxRates={taxRates} modifierGroups={menu.modifierGroups} />
      )}
    </>
  );
}
