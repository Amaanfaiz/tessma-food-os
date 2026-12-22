import Link from "next/link";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { Icon } from "@/components/ui/Icon";
import type { StorefrontBrand } from "@/lib/storefront-types";

/** All the brands at this kitchen. The current one has a tick and a ring, and is marked for screen readers too. */
export function BrandSwitcher({ locationSlug, brands, current }: { locationSlug: string; brands: StorefrontBrand[]; current: string }) {
  if (brands.length < 2) return null;
  return (
    <nav aria-label="Brands at this kitchen">
      <ul className="flex flex-wrap gap-2">
        {brands.map((b) => {
          const isCurrent = b.slug === current;
          return (
            <li key={b.slug}>
              <BrandTheme color={b.primaryColor}>
                <Link
                  href={`/order/${locationSlug}/${b.slug}`}
                  aria-current={isCurrent ? "page" : undefined}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-accent px-4 font-semibold text-on-accent ring-ink ring-offset-2 ring-offset-canvas hover:brightness-95 aria-[current=page]:ring-2"
                >
                  {isCurrent && <Icon name="check" className="size-4" />}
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
