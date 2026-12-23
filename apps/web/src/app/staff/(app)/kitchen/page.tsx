import { Suspense } from "react";
import { ChooseKitchen } from "@/components/staff/ChooseKitchen";
import { LoadingState } from "@/components/ui/states";

export default function KitchenPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading kitchens…" />}>
      <ChooseKitchen screen="kitchen" />
    </Suspense>
  );
}
