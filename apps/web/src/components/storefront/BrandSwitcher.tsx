import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import type { StorefrontBrand } from "@/lib/storefront-types";

/** All the brands at this kitchen. The current one has a tick and is filled in, and is marked for screen readers too. */
export function BrandSwitcher({ locationSlug, brands, current }: { locationSlug: string; brands: StorefrontBrand[]; current: string }) {
  if (brands.length < 2) return null;
  return (
    <nav aria-labelledby="brands-here" className="flex flex-col gap-2">
      <p id="brands-here" className="text-sm font-semibold text-ink-muted">
        Brands at this kitchen
      </p>
      <ul className="flex flex-wrap gap-2">
        {brands.map((b) => {
          const isCurrent = b.slug === current;
          return (
            <li key={b.slug}>
                <Link
                  href={`/order/${locationSlug}/${b.slug}`}
                  aria-current={isCurrent ? "page" : undefined}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border-strong bg-surface px-4 font-semibold whitespace-nowrap text-ink hover:border-ink aria-[current=page]:border-highlight aria-[current=page]:bg-highlight aria-[current=page]:text-on-highlight"
                >
                  {isCurrent && <Icon name="check" className="size-4" />}
                  {b.name}
                </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
