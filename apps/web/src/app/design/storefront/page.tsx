import type { Metadata } from "next";
import Link from "next/link";
import { StorefrontDesign } from "@/components/design/StorefrontDesign";
import { CustomerTheme } from "@/components/ui/CustomerTheme";

export const metadata: Metadata = { title: "Storefront design · Tessma Food OS", robots: { index: false } };

export default function StorefrontDesignPage() {
  return (
    <CustomerTheme className="flex-1">
      <p className="bg-warning-50 px-4 py-2 text-center text-sm text-warning-800">
        Design preview with a synthetic sample menu. Nothing here is a real order.{" "}
        <Link href="/design" className="font-semibold underline">
          Design system
        </Link>
      </p>
      <StorefrontDesign />
    </CustomerTheme>
  );
}
