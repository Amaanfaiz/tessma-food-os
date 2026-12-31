import "server-only";
import { notFound } from "next/navigation";
import type { ApiResult, Brand, Menu, TaxRate } from "./api";
import { requireStaff, staffGet, unwrap } from "./session";

/** 404 (missing, malformed or another tenant's id) → not-found page; other failures → error boundary. */
export function found<T>(result: ApiResult<T>): T {
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  return unwrap(result);
}

/** Everything the menu screens need for one brand, loaded in parallel. */
export async function loadBrandMenu(brandId: string) {
  const { me } = await requireStaff();
  const id = encodeURIComponent(brandId);
  const [brand, menu, taxRates] = await Promise.all([
    staffGet<Brand>(`/v1/brands/${id}`),
    staffGet<Menu>(`/v1/brands/${id}/menu`),
    staffGet<TaxRate[]>("/v1/tax-rates"),
  ]);
  return { isAdmin: me.user.role === "admin", isManager: me.user.role === "manager", brand: found(brand), menu: found(menu), taxRates: unwrap(taxRates) };
}
