import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CustomerTheme } from "@/components/ui/CustomerTheme";
import { Logo } from "@/components/ui/Logo";

export const metadata: Metadata = { title: { default: "Order · Tessma Food OS", template: "%s · Order · Tessma Food OS" } };
export const viewport: Viewport = { colorScheme: "light dark" };

/** Customer site. The frame is the same for everyone, signed in or not, so it can be cached. */
export default function OrderLayout({ children }: { children: ReactNode }) {
  return (
    <CustomerTheme className="flex min-h-full flex-1 flex-col">
      <p className="bg-panel px-4 py-1.5 text-center text-sm text-on-panel">Demo with a made-up menu and test payments. Nothing is cooked or charged.</p>
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2">
          <Link href="/order" className="inline-flex min-h-11 items-center gap-2.5 font-heading text-2xl font-bold text-gold hover:underline">
            <Logo />
            Tessma
          </Link>
          <Link
            href="/account"
            className="inline-flex min-h-11 items-center rounded-full border border-gold px-4 font-semibold text-gold hover:bg-surface"
          >
            Your account
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </CustomerTheme>
  );
}
