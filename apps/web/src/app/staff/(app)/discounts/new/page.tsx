import { Suspense } from "react";
import { DiscountForm } from "@/components/staff/DiscountForm";
import { PageHeader } from "@/components/staff/PageHeader";
import { ErrorState, LoadingState } from "@/components/ui/states";
import type { Location } from "@/lib/api";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function NewDiscountPage() {
  return (
    <>
      <PageHeader title="Add a discount code" back={{ href: "/staff/discounts", label: "Discount codes" }} />
      <Suspense fallback={<LoadingState label="Loading form…" rows={4} />}>
        <NewDiscount />
      </Suspense>
    </>
  );
}

async function NewDiscount() {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can add discount codes." />;
  const kitchens = unwrap(await staffGet<Location[]>("/v1/locations"));
  return <DiscountForm kitchens={kitchens.map(({ id, name }) => ({ id, name }))} initial={{ code: "", kind: "percent", value: "", minSpend: "", firstDay: "", lastDay: "", maxUses: "", from: "", until: "", locationIds: "", often: "once", times: "" }} />;
}
