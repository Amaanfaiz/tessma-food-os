import { ALLERGENS } from "./allergens";
import { DIETS, SPICE, type Diet, type Spice } from "./diets";
import type { StorefrontMenu, StorefrontProduct } from "./storefront-types";

/** One dish as the search knows it: small, because a kitchen page carries every dish of every brand. */
export type FoundDish = Pick<StorefrontProduct, "id" | "name" | "description" | "pricePence" | "diets" | "spice" | "photo" | "picture" | "isAvailable"> & {
  brand: { slug: string; name: string };
  section: string;
  /** In the dish however it is ordered: its own, and those that every answer to a required question has. */
  allergens: string[];
  /** Only with some choices. */
  someChoices: string[];
};

export const PRICES = [500, 800, 1200] as const;
export const SORTS = { usual: "Usual order", low: "Lowest price first", high: "Highest price first" } as const;
export type Sort = keyof typeof SORTS;
export type DishFilters = { q: string; diets: Diet[]; spice: Spice[]; maxPence: number | null; without: string[]; sort: Sort };
export const NO_FILTERS: DishFilters = { q: "", diets: [], spice: [], maxPence: null, without: [], sort: "usual" };
export const MAX_QUERY = 60;

export function dishesOf({ brand, categories }: StorefrontMenu): FoundDish[] {
  return categories.flatMap((c) =>
    c.products.map(({ id, name, description, pricePence, diets, spice, photo, picture, isAvailable, allergens, optionGroups }) => {
      const required = optionGroups.filter((g) => g.minSelect > 0 && g.options.length > 0);
      const always = new Set([...allergens, ...required.flatMap((g) => g.options[0].allergens.filter((a) => g.options.every((o) => o.allergens.includes(a))))]);
      const some = new Set(optionGroups.flatMap((g) => g.options.flatMap((o) => o.allergens)).filter((a) => !always.has(a)));
      return { id, name, description, pricePence, diets, spice, photo, picture, isAvailable, brand: { slug: brand.slug, name: brand.name }, section: c.name, allergens: [...always], someChoices: [...some] };
    }),
  );
}

// ---------- Words ----------

/** Words for the same food: what people type, and what a menu may call it. */
const SAME = [
  ["chips", "fries", "wedges"],
  ["prawn", "shrimp"],
  ["aubergine", "eggplant"],
  ["coke", "cola", "soda", "fizzy"],
  ["milkshake", "shake"],
  ["veg", "vegetable", "vegetarian", "veggie"],
  ["spicy", "chilli", "fiery"],
  ["dessert", "pudding"],
];
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const single = (word: string) => (word.length > 3 ? word.replace(/s$/, "") : word);
const meanings = (word: string) => [word, ...SAME.filter((group) => group.some((w) => single(w) === word)).flat().map(single)];

/** How many letters to change to get from one word to the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/** One slip in a word of five letters or more, two from eight. Shorter words are too easily another food. */
const nearly = (typed: string, word: string) => typed.length >= 5 && distance(typed, word) <= (typed.length >= 8 ? 2 : 1);

/** 0 = every word is in the name, 1 = somewhere else about the dish, null = not this dish. */
function rank(dish: FoundDish, query: string[], hit: (typed: string, word: string) => boolean): number | null {
  const name = plain(dish.name).map(single);
  const all = [...name, ...plain(`${dish.brand.name} ${dish.section} ${dish.description}`).map(single)];
  if (!query.every((q) => all.some((w) => hit(q, w)))) return null;
  return query.every((q) => name.some((w) => hit(q, w))) ? 0 : 1;
}

// ---------- Finding ----------

/** Food filters show only what is confirmed: a dish nobody has checked is left out, never guessed. */
const fits = (dish: FoundDish, f: DishFilters) =>
  f.diets.every((d) => dish.diets.includes(d)) &&
  (f.spice.length === 0 || f.spice.some((s) => dish.spice.includes(s))) &&
  (f.maxPence === null || dish.pricePence < f.maxPence) &&
  !f.without.some((a) => dish.allergens.includes(a));

/** The dishes that fit, sold-out ones last. A word that finds nothing is tried again with small spelling mistakes allowed. */
export function findDishes(dishes: FoundDish[], filters: DishFilters): FoundDish[] {
  const query = plain(filters.q).map(single);
  const left = dishes.filter((d) => fits(d, filters));
  const search = (hit: (typed: string, word: string) => boolean) =>
    left.flatMap((dish) => {
      const place = rank(dish, query, hit);
      return place === null ? [] : [{ dish, place }];
    });
  let found = search((typed, word) => meanings(typed).some((m) => word.startsWith(m)));
  if (found.length === 0) found = search((typed, word) => word.startsWith(typed) || nearly(typed, word));
  const price = { usual: 0, low: 1, high: -1 }[filters.sort];
  return found
    .sort((a, b) => Number(b.dish.isAvailable) - Number(a.dish.isAvailable) || price * (a.dish.pricePence - b.dish.pricePence) || a.place - b.place)
    .map((f) => f.dish);
}

/** For when nothing was found: what people here order most, still within the food filters. */
export function popularDishes(dishes: FoundDish[], popular: string[], filters: DishFilters, most = 4): FoundDish[] {
  const left = dishes.filter((d) => d.isAvailable && fits(d, { ...filters, maxPence: null }));
  const known = popular.flatMap((id) => left.find((d) => d.id === id) ?? []);
  return [...new Set([...known, ...left.filter((d) => d.photo)])].slice(0, most);
}

/** The filters that can find something here, so nobody taps one that is always empty. */
export function usefulFilters(dishes: FoundDish[]) {
  return {
    diets: (Object.keys(DIETS) as Diet[]).filter((d) => dishes.some((x) => x.diets.includes(d))),
    spice: (Object.keys(SPICE) as Spice[]).filter((s) => dishes.some((x) => x.spice.includes(s))),
    prices: PRICES.filter((p) => dishes.some((x) => x.pricePence < p) && dishes.some((x) => x.pricePence >= p)),
    allergens: Object.keys(ALLERGENS).filter((a) => dishes.some((x) => x.allergens.includes(a))),
  };
}

export const filterCount = (f: DishFilters) => f.diets.length + f.spice.length + f.without.length + (f.maxPence === null ? 0 : 1) + (f.sort === "usual" ? 0 : 1);
export const isSearching = (f: DishFilters) => f.q.trim() !== "" || filterCount(f) > 0;

// ---------- In the address, so Back and a shared link show the same dishes ----------

const known = <T extends string>(value: string | null, options: object): T[] => [...new Set((value ?? "").split(","))].filter((v): v is T => Object.hasOwn(options, v));

export function readFilters(params: Pick<URLSearchParams, "get">): DishFilters {
  const max = Number(params.get("under"));
  const [sort = "usual"] = known<Sort>(params.get("sort"), SORTS);
  return {
    q: (params.get("q") ?? "").slice(0, MAX_QUERY),
    diets: known<Diet>(params.get("diet"), DIETS),
    spice: known<Spice>(params.get("spice"), SPICE),
    maxPence: PRICES.find((p) => p === max) ?? null,
    without: known<string>(params.get("without"), ALLERGENS),
    sort,
  };
}

/** Other things in the address stay as they are. */
export function writeFilters(f: DishFilters, rest = ""): string {
  const params = new URLSearchParams(rest);
  const values = { q: f.q.trim(), diet: f.diets.join(","), spice: f.spice.join(","), under: f.maxPence === null ? "" : String(f.maxPence), without: f.without.join(","), sort: f.sort === "usual" ? "" : f.sort };
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  return params.toString();
}
