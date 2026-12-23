"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DriverBoard } from "./driver";

/** Slower than the kitchen's one second: this is a phone on mobile data, and a trip takes minutes. */
export const DRIVER_REFRESH_MS = 5000;

/**
 * Keeps the driver's page up to date. It rests while the phone is in a pocket and asks again as soon as they look.
 * Without a connection the last known deliveries stay: a driver on the road still needs the address.
 */
export function useDriverBoard(initial: DriverBoard) {
  const [board, setBoard] = useState(initial);
  const [offline, setOffline] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const changes = useRef(0); // a refresh that began before a tap must not undo what the tap showed

  useEffect(() => {
    if (signedOut) return;
    let stopped = false;
    let asking = false;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      clearTimeout(timer);
      if (asking || document.hidden) return;
      asking = true;
      const before = changes.current;
      try {
        const res = await fetch("/staff/driver-board", { cache: "no-store", signal: AbortSignal.timeout(8000) });
        if (stopped) return;
        // Signed out, or no longer a driver: customer details must not stay on this phone.
        if (res.status === 401 || res.status === 403) return setSignedOut(true);
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as DriverBoard;
        if (stopped) return;
        if (before === changes.current) setBoard(next);
        setOffline(false);
      } catch {
        if (!stopped) setOffline(true);
      }
      asking = false;
      if (!stopped) timer = setTimeout(ask, DRIVER_REFRESH_MS); // after the answer, so slow ones never pile up
    };
    timer = setTimeout(ask, DRIVER_REFRESH_MS);
    document.addEventListener("visibilitychange", ask);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [signedOut]);

  /** Shows the result of a tap at once. */
  const replace = useCallback((next: DriverBoard) => {
    changes.current += 1;
    setBoard(next);
  }, []);

  return { board, offline, signedOut, replace };
}
