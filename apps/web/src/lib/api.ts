import "server-only";

const API_URL = process.env.API_URL ?? "http://localhost:4000";
const TENANT_ID = process.env.TENANT_ID ?? "";

export type ApiHealth = { ok: true; time: string } | { ok: false; reason: string };

export type Brand = { id: string; slug: string; name: string; description: string; primaryColor: string };
export type BrandsResult = { ok: true; brands: Brand[] } | { ok: false; reason: string };

async function getJson(path: string, headers: Record<string, string> = {}): Promise<{ status: number; body: unknown }> {
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store", headers, signal: AbortSignal.timeout(3000) });
  return { status: res.status, body: await res.json().catch(() => null) };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** Asks the NestJS API whether it is up. Never throws: the page shows the reason instead. */
export async function getApiHealth(): Promise<ApiHealth> {
  try {
    const { status, body } = await getJson("/health");
    if (status !== 200) return { ok: false, reason: `API answered ${status}` };
    if (isObject(body) && body.status === "ok" && typeof body.time === "string") return { ok: true, time: body.time };
    return { ok: false, reason: "API sent an unexpected response" };
  } catch {
    return { ok: false, reason: "API is not reachable" };
  }
}

/** The tenant's brands, from GET /v1/brands. Never throws. */
export async function getBrands(): Promise<BrandsResult> {
  if (!TENANT_ID) return { ok: false, reason: "TENANT_ID is not set (see .env.example)" };
  try {
    const { status, body } = await getJson("/v1/brands", { "X-Tenant-Id": TENANT_ID });
    if (status !== 200 || !isObject(body) || !Array.isArray(body.data)) {
      const code = isObject(body) && isObject(body.error) ? String(body.error.code) : `status ${status}`;
      return { ok: false, reason: `Brands couldn’t be loaded (${code})` };
    }
    const brands = body.data.filter(
      (b): b is Brand =>
        isObject(b) &&
        typeof b.id === "string" &&
        typeof b.name === "string" &&
        typeof b.description === "string" &&
        typeof b.primaryColor === "string" &&
        /^#[0-9a-f]{6}$/i.test(b.primaryColor),
    );
    return { ok: true, brands };
  } catch {
    return { ok: false, reason: "API is not reachable" };
  }
}
