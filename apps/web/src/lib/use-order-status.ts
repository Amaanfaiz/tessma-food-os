"use client";

import { useEffect, useState } from "react";
import type { OrderStatus } from "./storefront-types";

/** Slower than the kitchen's one second: many customers may wait at once, and minutes matter here, not seconds. */
export const STATUS_REFRESH_MS = 5000;

const FINAL: OrderStatus[] = ["completed", "cancelled"];

/**
 * Keeps one order's status up to date. It stops once nothing can change any more, and rests while the
 * page is out of sight (a phone in a pocket), asking again as soon as the customer looks.
 */
export function useOrderStatus(locationSlug: string, orderId: string, initial: OrderStatus) {
  const [status, setStatus] = useState(initial);
  const [offline, setOffline] = useState(false);
  const finished = FINAL.includes(status);

  useEffect(() => {
    if (finished) return;
    let stopped = false;
    let asking = false;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      clearTimeout(timer);
      if (asking || document.hidden) return;
      asking = true;
      try {
        const path = `/order/${encodeURIComponent(locationSlug)}/orders/${encodeURIComponent(orderId)}/status`;
        const res = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as { status: OrderStatus };
        if (stopped) return;
        setStatus(next.status);
        setOffline(false);
      } catch {
        if (!stopped) setOffline(true);
      }
      asking = false;
      if (!stopped) timer = setTimeout(ask, STATUS_REFRESH_MS); // after the answer, so slow ones never pile up
    };
    timer = setTimeout(ask, STATUS_REFRESH_MS);
    document.addEventListener("visibilitychange", ask);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [locationSlug, orderId, finished]);

  return { status, offline, finished };
}
