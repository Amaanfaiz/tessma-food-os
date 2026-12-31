import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { apiRequest, type ApiResult } from "./api";
import { STOREFRONT_TAG } from "./storefront-tag";

/**
 * Customer-facing reads. Public data only (no sign-in), so it is cached and shared by every
 * visitor, then refreshed straight away when staff change a menu, brand or location
 * (`updateTag(STOREFRONT_TAG)` in the staff actions) and at least every minute anyway.
 *
 * Which business this site belongs to is configuration (STOREFRONT_TENANT_SLUG), never input.
 * Availability shown here is a convenience: ordering (Day 7) re-checks it on the server.
 */
export const TENANT = () => process.env.STOREFRONT_TENANT_SLUG ?? "tessma-demo";

export type {
  StorefrontBrand,
  StorefrontInfo,
  StorefrontLocation,
  StorefrontMenu,
  StorefrontOptionGroup,
  StorefrontProduct,
} from "./storefront-types";
import type { CollectionSlots, StorefrontInfo, StorefrontMenu } from "./storefront-types";

/** "Not found" is a normal answer and is cached; an unreachable or failing API throws, so it never is. */
function orThrow<T>(result: ApiResult<T>): T | null {
  if (result.ok) return result.data;
  if (result.status === 404 || result.status === 400) return null;
  throw new Error(`Storefront read failed: ${result.status} ${result.code}`);
}

/** At request time: a pause can end while its answer is still in the cache. */
export async function getStorefront(): Promise<StorefrontInfo | null> {
  const shop = await cachedStorefront();
  await connection();
  const now = Date.now();
  const isOver = (until?: string | null) => typeof until === "string" && Date.parse(until) <= now;
  return shop && { ...shop, locations: shop.locations.map((l) => (isOver(l.ordersOff?.until) ? { ...l, ordersOff: null } : l)) };
}

async function cachedStorefront(): Promise<StorefrontInfo | null> {
  "use cache";
  cacheTag(STOREFRONT_TAG);
  cacheLife("minutes");
  return orThrow(await apiRequest<StorefrontInfo>(`/v1/storefront/${TENANT()}`, { cacheable: true }));
}

export async function getStorefrontMenu(locationSlug: string, brandSlug: string): Promise<StorefrontMenu | null> {
  "use cache";
  cacheTag(STOREFRONT_TAG);
  cacheLife("minutes");
  const path = `/v1/storefront/${TENANT()}/locations/${encodeURIComponent(locationSlug)}/brands/${encodeURIComponent(brandSlug)}/menu`;
  return orThrow(await apiRequest<StorefrontMenu>(path, { cacheable: true }));
}

/** Ids of what people order most here. Only a help, so a failure is an empty list. */
export async function getPopularDishes(locationSlug: string): Promise<string[]> {
  return cachedPopular(locationSlug).catch(() => []);
}
async function cachedPopular(locationSlug: string): Promise<string[]> {
  "use cache";
  cacheTag(STOREFRONT_TAG);
  cacheLife("hours");
  return orThrow(await apiRequest<string[]>(`/v1/storefront/${TENANT()}/locations/${encodeURIComponent(locationSlug)}/popular`, { cacheable: true })) ?? [];
}

/** A location from the shop's list, or null. */
export async function getStorefrontLocation(locationSlug: string) {
  const shop = await getStorefront();
  const location = shop?.locations.find((l) => l.slug === locationSlug);
  return shop && location ? { shop, location } : null;
}

/** Never cached: the times on offer change by the minute. */
export async function getCollectionSlots(locationSlug: string): Promise<CollectionSlots | null> {
  return orThrow(await apiRequest<CollectionSlots>(`/v1/storefront/${TENANT()}/locations/${encodeURIComponent(locationSlug)}/collection-slots`));
}
