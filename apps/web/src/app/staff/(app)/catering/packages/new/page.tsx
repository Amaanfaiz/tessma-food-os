import { Suspense } from "react";
import { CateringItemForm } from "@/components/staff/CateringItemForm";
import { PageHeader } from "@/components/staff/PageHeader";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { requireStaff } from "@/lib/session";

export default function NewCateringItemPage() {
  return (
    <>
      <PageHeader title="Add a package or extra" back={{ href: "/staff/catering/packages", label: "Packages and prices" }} />
      <Suspense fallback={<LoadingState label="Loading form…" rows={4} />}>
        <NewItem />
      </Suspense>
    </>
  );
}

async function NewItem() {
  const { me } = await requireStaff();
  return me.user.role === "admin" ? <CateringItemForm /> : <ErrorState title="Only admins can add catering packages." />;
}
