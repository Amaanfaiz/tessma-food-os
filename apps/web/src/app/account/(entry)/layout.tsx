import type { ReactNode } from "react";
import { CustomerTheme } from "@/components/ui/CustomerTheme";

/** Signing in and joining: the customer look, with a full-height panel instead of the usual header. */
export default function EntryLayout({ children }: { children: ReactNode }) {
  return <CustomerTheme className="flex min-h-full flex-1 flex-col">{children}</CustomerTheme>;
}
