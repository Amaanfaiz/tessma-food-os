"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

/** Copies a page's full address. If the browser doesn't allow that, it shows the address instead. */
export function CopyLink({ path, label }: { path: string; label: string }) {
  const [result, setResult] = useState<string | null>(null);
  const copy = async () => {
    const url = new URL(path, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setResult("Copied.");
    } catch {
      setResult(`Copy this address: ${url}`);
    }
  };
  return (
    <div className="flex flex-col items-start gap-2">
      <Button onClick={() => void copy()}>{label}</Button>
      <p role="status" className="max-w-full text-sm break-all text-ink">
        {result}
      </p>
    </div>
  );
}
