"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { KitchenMessage, Message } from "./messages";
import type { Expected, OrderStatus, OrderStep } from "./storefront-types";

/** Slower than the kitchen's one second: many customers may wait at once, and minutes matter here, not seconds. */
export const STATUS_REFRESH_MS = 5000;

/** The kitchen can still take back a wrong "Collected", so the page keeps looking, but less often. */
export const COLLECTED_REFRESH_MS = 30_000;

/** Where the order is, since when, and what is expected. They change together. */
export type OrderTimes = { status: OrderStatus; steps: OrderStep[]; expected: Expected | null };

/**
 * Keeps one order's status, and the messages with its driver, up to date. It slows down once the order is collected, stops if it
 * is cancelled, and rests while the page is out of sight (a phone in a pocket), asking again as soon as the customer looks.
 */
export function useOrderStatus(locationSlug: string, orderId: string, initial: OrderTimes, initialMessages: Message[] | null = null, initialKitchenMessages: KitchenMessage[] = []) {
  const [{ status, steps, expected }, setTimes] = useState(initial);
  const [messages, setMessages] = useState(initialMessages);
  const [kitchenMessages, setKitchenMessages] = useState(initialKitchenMessages);
  const sent = useRef(0); // a refresh that began before a message was sent must not hide it
  const [offline, setOffline] = useState(false);
  const finished = status === "cancelled";
  const pause = status === "completed" ? COLLECTED_REFRESH_MS : STATUS_REFRESH_MS;

  useEffect(() => {
    if (finished) return;
    let stopped = false;
    let asking = false;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      clearTimeout(timer);
      if (asking || document.hidden) return;
      asking = true;
      const before = sent.current;
      try {
        const path = `/order/${encodeURIComponent(locationSlug)}/orders/${encodeURIComponent(orderId)}/status`;
        const res = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as OrderTimes & { driverMessages?: Message[] | null; kitchenMessages?: KitchenMessage[] };
        if (stopped) return;
        setTimes({ status: next.status, steps: next.steps ?? [], expected: next.expected ?? null });
        setKitchenMessages(next.kitchenMessages ?? []);
        if (before === sent.current) setMessages(next.driverMessages ?? null);
        setOffline(false);
      } catch {
        if (!stopped) setOffline(true);
      }
      asking = false;
      if (!stopped) timer = setTimeout(ask, pause); // after the answer, so slow ones never pile up
    };
    timer = setTimeout(ask, pause);
    document.addEventListener("visibilitychange", ask);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [locationSlug, orderId, finished, pause]);

  /** Shows a sent message at once. */
  const showMessages = useCallback((next: Message[]) => {
    sent.current += 1;
    setMessages(next);
  }, []);

  return { status, steps, expected, messages, kitchenMessages, showMessages, offline, finished: finished || status === "completed" };
}
