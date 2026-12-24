"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export const AUTO_REFRESH_MS = 30_000;

/** Fetches the page again now and then while somebody is looking at it, and at once when they come back to it. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) router.refresh();
    };
    const timer = setInterval(refresh, AUTO_REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return null;
}
