"use client";

import { useCallback, useSyncExternalStore } from "react";

/** The discount code typed at one kitchen, kept next to its basket so checkout uses it too. "" = none. */
const storageKey = (locationSlug: string) => `tessma.discount.v1.${locationSlug}`;
/** Used when the browser blocks storage. */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

function read(locationSlug: string): string {
  try {
    return window.localStorage.getItem(storageKey(locationSlug)) ?? "";
  } catch {
    return memory.get(locationSlug) ?? "";
  }
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useDiscountCode(locationSlug: string) {
  const code = useSyncExternalStore(subscribe, () => read(locationSlug), () => "");
  const setCode = useCallback(
    (next: string) => {
      memory.set(locationSlug, next);
      try {
        if (next) window.localStorage.setItem(storageKey(locationSlug), next);
        else window.localStorage.removeItem(storageKey(locationSlug));
      } catch {
        // Storage blocked: remembered until the page is reloaded.
      }
      for (const l of listeners) l();
    },
    [locationSlug],
  );
  return [code, setCode] as const;
}
