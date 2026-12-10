"use client";

import { useCallback, useSyncExternalStore } from "react";
import { parseBasket, type BasketItem } from "./basket";

/**
 * One basket per kitchen, in localStorage (no account, no personal data: ADR 0004). Shared by every
 * component on the page and kept in step across browser tabs.
 */
const storageKey = (locationSlug: string) => `tessma.basket.v1.${locationSlug}`;
const EMPTY: BasketItem[] = [];
const listeners = new Set<() => void>();
const parsed = new Map<string, { raw: string | null; items: BasketItem[] }>();

function read(locationSlug: string): BasketItem[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(storageKey(locationSlug));
  } catch {
    return EMPTY; // storage blocked (private mode, settings)
  }
  const cached = parsed.get(locationSlug);
  if (cached && cached.raw === raw) return cached.items; // same array → no needless re-render
  const items = parseBasket(raw);
  parsed.set(locationSlug, { raw, items });
  return items;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith("tessma.basket.")) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function useBasket(locationSlug: string) {
  const items = useSyncExternalStore(subscribe, () => read(locationSlug), () => EMPTY);
  const update = useCallback(
    (change: (items: BasketItem[]) => BasketItem[]) => {
      const next = change(read(locationSlug));
      try {
        if (next.length === 0) window.localStorage.removeItem(storageKey(locationSlug));
        else window.localStorage.setItem(storageKey(locationSlug), JSON.stringify(next));
      } catch {
        // Storage full or blocked: the basket simply doesn't persist.
      }
      for (const l of listeners) l();
    },
    [locationSlug],
  );
  return [items, update] as const;
}
