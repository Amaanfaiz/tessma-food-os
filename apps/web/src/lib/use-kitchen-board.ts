"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { KitchenBoard, KitchenOrder } from "./order-types";

/**
 * AC-06: a new order must show within two seconds. This is the pause after each answer, so the wait
 * is at most this plus one request: it has to be well under two seconds.
 */
export const REFRESH_MS = 1000;

/**
 * Keeps a kitchen screen up to date. If the connection drops, the last known orders stay on screen
 * and `offline` is true: a kitchen must never face an empty screen because of the network.
 */
export function useKitchenBoard(initial: KitchenBoard) {
  const [board, setBoard] = useState(initial);
  const [offline, setOffline] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const changes = useRef(0); // a refresh that began before a tap must not undo what the tap showed
  const locationId = initial.location.id;

  useEffect(() => {
    if (signedOut) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      const before = changes.current;
      try {
        const res = await fetch(`/staff/kitchen-board/${locationId}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
        if (stopped) return;
        if (res.status === 401) return setSignedOut(true);
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as KitchenBoard;
        if (stopped) return;
        if (before === changes.current) setBoard(next);
        setOffline(false);
      } catch {
        if (!stopped) setOffline(true);
      }
      if (!stopped) timer = setTimeout(ask, REFRESH_MS); // after the answer, so slow ones never pile up
    };
    timer = setTimeout(ask, REFRESH_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [locationId, signedOut]);

  /** Shows the result of a tap at once, without waiting for the next refresh. An undone "Collected" comes back. */
  const replace = useCallback((order: KitchenOrder) => {
    changes.current += 1;
    setBoard((b) => {
      const others = b.orders.filter((o) => o.id !== order.id);
      // Same order as the API: what is due first. Both values sort as text.
      const key = (o: KitchenOrder) => `${o.collectionAt} ${o.id}`;
      return { ...b, orders: order.status === "completed" || order.status === "cancelled" ? others : [...others, order].sort((x, y) => (key(x) < key(y) ? -1 : 1)) };
    });
  }, []);

  /** What was just switched here: who accepts new orders, or whether they come in. */
  const setLocation = useCallback((changed: Partial<KitchenBoard["location"]>) => {
    changes.current += 1;
    setBoard((b) => ({ ...b, location: { ...b.location, ...changed } }));
  }, []);

  return { board, offline, signedOut, replace, setLocation };
}
