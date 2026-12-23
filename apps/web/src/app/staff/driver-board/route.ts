import { apiRequest } from "@/lib/api";
import type { DriverBoard } from "@/lib/driver";
import { getSessionToken } from "@/lib/session";

/** What the driver's page keeps asking for. The session cookie stays on this server. */
export async function GET() {
  const token = await getSessionToken();
  const headers = { "Cache-Control": "no-store" };
  if (!token) return Response.json({ error: "unauthenticated" }, { status: 401, headers });
  const result = await apiRequest<DriverBoard>("/v1/driver/orders", { token });
  return result.ok
    ? Response.json(result.data, { headers })
    : Response.json({ error: result.code }, { status: result.status || 503, headers });
}
