import "server-only";

export type ApiHealth =
  | { ok: true; time: string }
  | { ok: false; reason: string };

const API_URL = process.env.API_URL ?? "http://localhost:4000";

/** Asks the NestJS API whether it is up. Never throws: the page shows the reason instead. */
export async function getApiHealth(): Promise<ApiHealth> {
  try {
    const res = await fetch(`${API_URL}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return { ok: false, reason: `API answered ${res.status}` };
    const body: unknown = await res.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "status" in body &&
      body.status === "ok" &&
      "time" in body &&
      typeof body.time === "string"
    ) {
      return { ok: true, time: body.time };
    }
    return { ok: false, reason: "API sent an unexpected response" };
  } catch {
    return { ok: false, reason: "API is not reachable" };
  }
}
