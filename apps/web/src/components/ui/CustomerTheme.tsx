import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { cx } from "./cx";

// Both are free (SIL Open Font License) and served from our own site, so nothing is requested from Google.
const heading = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["opsz"] });
const body = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });

/** Everything inside gets the customer look: warm colours, serif headings, rounder shapes (`.customer` in globals.css). */
export function CustomerTheme({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("customer", heading.variable, body.variable, className)}>{children}</div>;
}
