"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { AllergenList } from "@/components/ui/AllergenList";
import { Button, buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { DietLine } from "@/components/ui/DietLine";
import { DishImage } from "@/components/ui/FoodPhoto";
import { Icon } from "@/components/ui/Icon";
import { Price } from "@/components/ui/Price";
import { allergenLabel } from "@/lib/allergens";
import { DIETS } from "@/lib/diets";
import { dishesOf, filterCount, findDishes, isSearching, MAX_QUERY, NO_FILTERS, popularDishes, readFilters, usefulFilters, writeFilters, type DishFilters, type FoundDish } from "@/lib/dish-search";
import type { StorefrontMenu } from "@/lib/storefront-types";
import { suggestionsFor } from "@/lib/suggestions";
import { DishFilterDialog } from "./DishFilterDialog";
import { ProductCard } from "./ProductCard";

type Props = {
  locationSlug: string;
  /** Every dish of the kitchen. Leave out on a brand's own page. */
  dishes?: FoundDish[];
  /** A brand's own page: its dishes, which can go in the basket straight from the results. */
  menu?: StorefrontMenu;
  /** Ids, the most ordered first. */
  popular: string[];
  /** What is being searched, for the label. */
  place: string;
  /** Set when other brands here can be searched too. */
  kitchenName?: string;
  /** Some menus couldn't be read. */
  incomplete?: boolean;
  /** The page as usual, while nobody is searching. */
  children: ReactNode;
};

const CHIP = "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border-strong bg-surface px-4 font-semibold whitespace-nowrap text-ink hover:border-ink aria-pressed:border-highlight aria-pressed:bg-highlight aria-pressed:text-on-highlight";
const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/** Search and filters above a menu. The results take the place of the page below, and the address remembers them. */
export function DishSearch({ locationSlug, dishes: given, menu, popular, place, kitchenName, incomplete = false, children }: Props) {
  const params = useSearchParams();
  const [filters, setFilters] = useState<DishFilters>(() => readFilters(params));
  const [choosing, setChoosing] = useState(false);
  const dishes = useMemo(() => given ?? (menu ? dishesOf(menu) : []), [given, menu]);
  const useful = useMemo(() => usefulFilters(dishes), [dishes]);
  const searching = isSearching(filters);
  const found = useMemo(() => (searching ? findDishes(dishes, filters) : dishes), [searching, dishes, filters]);
  const top = useRef<HTMLElement>(null);
  /** The big photo above would leave no room for the results on a phone. */
  const makeRoom = () => top.current?.scrollIntoView({ block: "start", behavior: "instant" });
  const change = (part: Partial<DishFilters>) => setFilters((f) => ({ ...f, ...part }));

  // A link to one dish: Next.js looks for it before the menu is there. A search left on this page earlier would hide it.
  const onBrandPage = menu !== undefined;
  useEffect(() => {
    const { hash, search } = window.location;
    if (!onBrandPage || !hash.startsWith("#dish-") || isSearching(readFilters(new URLSearchParams(search)))) return;
    let frame = requestAnimationFrame(() => {
      setFilters(NO_FILTERS);
      frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
    });
    return () => cancelAnimationFrame(frame);
  }, [onBrandPage]);

  // A moment after the last letter: browsers limit how often a page may change its address.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = writeFilters(filters, window.location.search);
      if (next === new URLSearchParams(window.location.search).toString()) return;
      window.history.replaceState(null, "", `${window.location.pathname}${next ? `?${next}` : window.location.hash}`);
    }, 300);
    return () => clearTimeout(timer);
  }, [filters]);

  const count = filterCount(filters);
  const card = (dish: FoundDish) => (
    <li key={dish.id}>
      <Result dish={dish} menu={menu} locationSlug={locationSlug} without={filters.without} />
    </li>
  );
  const nothing = found.length === 0 ? popularDishes(dishes, popular, filters) : [];

  return (
    <div className="flex flex-col gap-6">
      <search ref={top} className="flex scroll-mt-4 flex-col gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            // The results are already there; this puts the phone's keyboard away.
            (document.activeElement as HTMLElement | null)?.blur();
          }}
          className="relative"
        >
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-muted" />
          <input
            role="searchbox"
            onFocus={makeRoom}
            aria-label={`Search dishes at ${place}`}
            placeholder={menu ? `Search ${place}` : "Search dishes from every brand"}
            value={filters.q}
            onChange={(e) => change({ q: e.target.value })}
            maxLength={MAX_QUERY}
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            className="min-h-12 w-full rounded-full border border-border-strong bg-surface pr-14 pl-12 text-base text-ellipsis text-ink placeholder:text-ink-muted"
          />
          {filters.q && (
            <button type="button" aria-label="Clear the search" onClick={() => change({ q: "" })} className="absolute inset-y-0 right-1 flex w-12 items-center justify-center rounded-full text-ink">
              <Icon name="close" />
            </button>
          )}
        </form>
        <div role="group" aria-label="Filters" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1">
          <button type="button" aria-haspopup="dialog" onClick={() => setChoosing(true)} className={CHIP}>
            <Icon name="filter" className="size-4" />
            {count > 0 ? `Filters (${count})` : "Filters"}
          </button>
          {useful.diets.map((d) => (
            <button key={d} type="button" aria-pressed={filters.diets.includes(d)} onClick={() => {
                change({ diets: toggle(filters.diets, d) });
                makeRoom();
              }}
              className={CHIP}>
              {filters.diets.includes(d) && <Icon name="check" className="size-4" />}
              {DIETS[d]}
            </button>
          ))}
        </div>
      </search>

      {choosing && (
        <DishFilterDialog
          filters={filters}
          useful={useful}
          count={found.length}
          onChange={change}
          onClear={() => setFilters({ ...NO_FILTERS, q: filters.q })}
          onClose={() => {
            setChoosing(false);
            makeRoom();
          }}
        />
      )}

      {/* Always there, so a screen reader hears each new number. */}
      <div role="status" className={cx(!searching && "sr-only")}>
        {searching && (
          <p className="text-xl font-bold text-ink">
            {found.length === 0 ? "No dishes found" : `${found.length} ${found.length === 1 ? "dish" : "dishes"}`}
          </p>
        )}
      </div>
      {!searching ? (
        children
      ) : (
        <div className="-mt-3 flex min-h-[85dvh] flex-col gap-5">
          {found.length === 0 && (
            <p className="text-pretty text-ink-muted">
              {count > 0 ? "Try fewer filters, or another word." : "Check the spelling, or try a shorter word like “chicken”."}
            </p>
          )}
          {filters.without.length > 0 && (
            <p className="rounded-md border border-border bg-surface px-4 py-3 text-pretty text-ink-muted">
              <strong className="block text-ink">Do you have an allergy?</strong>
              Everything is cooked in one kitchen, so traces are possible. Tell us at the checkout.
            </p>
          )}
          {incomplete && <p className="text-ink-muted">Some menus can’t be read right now, so dishes may be missing.</p>}
          {found.length > 0 && <ul className="grid gap-4 md:grid-cols-2">{found.map(card)}</ul>}
          {nothing.length > 0 && (
            <section aria-labelledby="popular-instead" className="flex flex-col gap-3">
              <h2 id="popular-instead" className="text-xl font-bold text-ink">
                Popular here
              </h2>
              <ul className="grid gap-4 md:grid-cols-2">{nothing.map(card)}</ul>
            </section>
          )}
          <div className="flex flex-wrap gap-3">
            {kitchenName && (
              <Link href={`/order/${locationSlug}?${writeFilters(filters)}`} className={buttonClass({ variant: "secondary" })}>
                Search every brand here
              </Link>
            )}
            <Button variant="secondary" onClick={() => setFilters(NO_FILTERS)}>
              Clear everything
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Result({ dish, menu, locationSlug, without }: { dish: FoundDish; menu?: StorefrontMenu; locationSlug: string; without: string[] }) {
  const product = menu?.categories.flatMap((c) => c.products).find((p) => p.id === dish.id);
  const added = dish.someChoices.filter((a) => without.includes(a));
  const warning = added.length > 0 && <p className="text-sm font-semibold text-ink">Some choices contain {added.map((a) => allergenLabel(a).toLowerCase()).join(", ")}.</p>;
  if (menu && product) {
    return (
      <ProductCard product={product} brand={menu.brand} locationSlug={locationSlug} suggestions={product.optionGroups.length > 0 ? suggestionsFor(menu.categories, product) : []}>
        {warning}
      </ProductCard>
    );
  }
  return (
    <Link
      href={`/order/${locationSlug}/${dish.brand.slug}#dish-${dish.id}`}
      className="group flex h-full gap-3 rounded-lg border border-border bg-surface p-3 shadow-card hover:border-border-strong sm:gap-4 sm:p-4"
    >
      <DishImage photo={dish.photo} picture={dish.picture} faded={!dish.isAvailable} sizes="7rem" className="size-24 sm:size-28" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-sm font-semibold text-ink-muted">{dish.brand.name}</span>
        <span className="text-lg/snug font-semibold text-ink group-hover:underline">{dish.name}</span>
        <DietLine diets={dish.diets} spice={dish.spice} />
        <AllergenList allergens={dish.allergens} />
        {warning}
        <span className="mt-auto flex items-center justify-between gap-3">
          <Price pence={dish.pricePence} />
          {!dish.isAvailable && <span className="font-semibold text-danger-700">Sold out</span>}
        </span>
      </span>
    </Link>
  );
}
