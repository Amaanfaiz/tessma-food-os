import { Suspense } from "react";
import { LoyaltyForm } from "@/components/staff/LoyaltyForm";
import { PageHeader } from "@/components/staff/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { loyaltyExample, type LoyaltyRules } from "@/lib/loyalty";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function LoyaltyPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading loyalty rules…" rows={5} />}>
      <Loyalty />
    </Suspense>
  );
}

async function Loyalty() {
  const { me } = await requireStaff();
  if (me.user.role !== "admin") return <ErrorState title="Only admins can change the loyalty rules." />;
  const rules = unwrap(await staffGet<LoyaltyRules>("/v1/loyalty"));
  return (
    <>
      <PageHeader title="Loyalty">
        <Badge tone={rules.isActive ? "success" : "neutral"}>{rules.isActive ? "On" : "Switched off"}</Badge>
      </PageHeader>
      <p className="max-w-2xl text-pretty text-ink">
        For customers with an account. {loyaltyExample(rules)}
      </p>
      <LoyaltyForm rules={rules} />
    </>
  );
}
