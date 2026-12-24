import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { default: "Your account · Tessma Food OS", template: "%s · Tessma Food OS" },
  robots: { index: false },
};

/** Two frames inside: `(home)` looks like the ordering pages, `(entry)` is for getting in. */
export default function AccountLayout({ children }: { children: ReactNode }) {
  return children;
}
