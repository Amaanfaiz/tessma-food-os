import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DiscountForm } from "@/components/staff/DiscountForm";
import { PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { ErrorState, LoadingState } from "@/components/ui/states";
import type { Location } from "@/lib/api";
import { DISCOUNT_STATUS, toForm, type Discount } from "@/lib/discounts";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function DiscountPage({ params }: PageProps<"/staff/discounts/[discountId]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading discount code…" rows={4} />}>
      <EditDiscount params={params} />
    </Suspense>
  );
}

async function EditDiscount({ params }: { params: Promise<{ discountId: string }> }) {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can change discount codes." />;
  const { discountId } = await params;
  const [result, locations] = await Promise.all([staffGet<Discount>(`/v1/discounts/${encodeURIComponent(discountId)}`), staffGet<Location[]>("/v1/locations")]);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const discount = unwrap(result);
  return (
    <>
      <PageHeader title={`Code ${discount.code}`} back={{ href: "/staff/discounts", label: "Discount codes" }}>
        <Badge tone={DISCOUNT_STATUS[discount.status].tone}>{DISCOUNT_STATUS[discount.status].label}</Badge>
      </PageHeader>
      <DiscountForm saved={{ id: discount.id, isActive: discount.isActive }} kitchens={unwrap(locations).map(({ id, name }) => ({ id, name }))} initial={toForm(discount)} />
    </>
  );
}
