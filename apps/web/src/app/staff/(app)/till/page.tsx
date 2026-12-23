import { Suspense } from "react";
import { ChooseKitchen } from "@/components/staff/ChooseKitchen";
import { LoadingState } from "@/components/ui/states";

export default function TillPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading kitchens…" />}>
      <ChooseKitchen screen="till" />
    </Suspense>
  );
}
