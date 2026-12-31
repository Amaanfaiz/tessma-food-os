import "server-only";
import type { Brand, Location } from "./api";
import { staffGet, unwrap } from "./session";

/** The kitchens someone can be given on the Team pages, each with the brands that trade there. */
export async function teamKitchens() {
  const [locations, brands] = await Promise.all([staffGet<Location[]>("/v1/locations"), staffGet<Brand[]>("/v1/brands")]);
  const all = unwrap(brands);
  return unwrap(locations).map(({ id, name, brandIds }) => ({ id, name, brands: all.filter((b) => brandIds.includes(b.id)).map((b) => ({ id: b.id, name: b.name })) }));
}
