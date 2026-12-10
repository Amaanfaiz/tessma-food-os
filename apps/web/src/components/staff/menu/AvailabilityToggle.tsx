"use client";

import { useFormStatus } from "react-dom";
import { setProductAvailabilityAction } from "@/app/staff/menu-actions";
import { Button } from "@/components/ui/Button";

/** One-tap "sold out" switch. The label names the product so screen-reader users know which. */
export function AvailabilityToggle({ productId, productName, isAvailable }: { productId: string; productName: string; isAvailable: boolean }) {
  return (
    <form action={setProductAvailabilityAction.bind(null, productId, !isAvailable)}>
      <ToggleButton label={isAvailable ? `Mark ${productName} sold out` : `Make ${productName} available`}>
        {isAvailable ? "Mark sold out" : "Make available"}
      </ToggleButton>
    </form>
  );
}

function ToggleButton({ label, children }: { label: string; children: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="secondary" aria-label={label} loading={pending} loadingLabel="Saving…">
      {children}
    </Button>
  );
}
