"use client";

import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/states";

/** The menu couldn't be loaded (API down or failing). Nothing is cached in that case. */
export default function OrderError({ retry }: { retry: () => void }) {
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <ErrorState icon title="We couldn’t load the menu.">Please try again in a moment.</ErrorState>
      <div>
        <Button variant="secondary" onClick={() => retry()}>
          Try again
        </Button>
      </div>
    </div>
  );
}
