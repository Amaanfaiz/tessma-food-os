"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { QuantityStepper } from "@/components/ui/QuantityStepper";

/** The parts of the gallery that need state. */
export function GalleryInteractive() {
  const [qty, setQty] = useState(1);
  const [saving, setSaving] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-4">
      <QuantityStepper value={qty} onChange={setQty} label="Example item" />
      <Button
        loading={saving}
        loadingLabel="Saving…"
        onClick={() => {
          setSaving(true);
          setTimeout(() => setSaving(false), 1500);
        }}
      >
        Try loading state
      </Button>
    </div>
  );
}
