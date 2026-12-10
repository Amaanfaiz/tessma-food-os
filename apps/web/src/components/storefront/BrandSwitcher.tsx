import Link from "next/link";
import { BrandTheme } from "@/components/ui/BrandTheme";
import type { StorefrontBrand } from "@/lib/storefront-types";

/** All the brands at this kitchen; the current one is marked for screen readers too. */
export function BrandSwitcher({ locationSlug, brands, current }: { locationSlug: string; brands: StorefrontBrand[]; current: string }) {
  if (brands.length < 2) return null;
  return (
    <nav aria-label="Brands at this kitchen" className="overflow-x-auto">
      <ul className="flex gap-2 pb-1">
        {brands.map((b) => {
          const isCurrent = b.slug === current;
          return (
            <li key={b.slug}>
              <BrandTheme color={b.primaryColor}>
                <Link
                  href={`/order/${locationSlug}/${b.slug}`}
                  aria-current={isCurrent ? "page" : undefined}
                  className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border-2 border-accent px-4 font-semibold text-ink hover:bg-canvas aria-[current=page]:bg-accent aria-[current=page]:text-on-accent"
                >
                  {b.name}
                </Link>
              </BrandTheme>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
