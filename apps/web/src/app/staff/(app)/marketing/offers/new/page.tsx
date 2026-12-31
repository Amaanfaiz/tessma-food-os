import { Suspense } from "react";
import { OfferForm } from "@/components/staff/OfferForms";
import { PageHeader } from "@/components/staff/PageHeader";
import { ErrorState, LoadingState } from "@/components/ui/states";
import type { Discount } from "@/lib/discounts";
import { codeChoices } from "@/lib/offers";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function NewOfferPage() {
  return (
    <>
      <PageHeader title="Write an offer" back={{ href: "/staff/marketing", label: "Marketing" }} />
      <Suspense fallback={<LoadingState label="Loading form…" rows={4} />}>
        <NewOffer />
      </Suspense>
    </>
  );
}

async function NewOffer() {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can write offers." />;
  const discounts = unwrap(await staffGet<Discount[]>("/v1/discounts"));
  return (
    <>
      <p className="max-w-2xl text-ink">Saving sends nothing. On the next page you see the message as customers would, and choose when it goes.</p>
      <OfferForm id={null} initial={{ subject: "", text: "", discountId: "" }} codes={codeChoices(discounts, null)} />
    </>
  );
}
