"use client";

import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/states";

/** Shown when the API is down or answers unexpectedly. Details stay in the server log. */
export default function StaffError({ retry }: { retry: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <ErrorState title="Something went wrong loading this page.">
        The server may be unavailable. Try again in a moment; if it keeps happening, check that the API is running.
      </ErrorState>
      <div>
        <Button variant="secondary" onClick={() => retry()}>
          Try again
        </Button>
      </div>
    </div>
  );
}
