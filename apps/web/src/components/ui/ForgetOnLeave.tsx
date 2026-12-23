"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Next.js keeps pages you leave in the document, hidden, with everything in them. A password must not
 * stay behind like that or come back later, so this starts its content afresh once the page is left.
 */
export function ForgetOnLeave({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    clearTimeout(timer.current); // still here: React only ran the effect twice (development)
    return () => {
      timer.current = setTimeout(() => setVisit((n) => n + 1), 0);
    };
  }, []);
  return <Fragment key={visit}>{children}</Fragment>;
}
