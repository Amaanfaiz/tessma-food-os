import { Suspense } from "react";
import { BrandForm } from "@/components/staff/BrandForm";
import { PageHeader } from "@/components/staff/PageHeader";
import { ErrorState, LoadingState } from "@/components/ui/states";
import type { Company } from "@/lib/api";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function NewBrandPage() {
  return (
    <>
      <PageHeader title="New brand" back={{ href: "/staff/brands", label: "Brands" }} />
      <Suspense fallback={<LoadingState label="Loading form…" rows={4} />}>
        <NewBrand />
      </Suspense>
    </>
  );
}

async function NewBrand() {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can create brands." />;
  const companies = unwrap(await staffGet<Company[]>("/v1/companies"));
  return <BrandForm companies={companies} />;
}
