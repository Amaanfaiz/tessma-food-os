import { apiRequest } from "@/lib/api";
import type { KitchenBoard } from "@/lib/order-types";
import { getSessionToken } from "@/lib/session";

/** What the kitchen screen keeps asking for. The session cookie stays on this server. */
export async function GET(_request: Request, { params }: RouteContext<"/staff/kitchen-board/[locationId]">) {
  const token = await getSessionToken();
  const headers = { "Cache-Control": "no-store" };
  if (!token) return Response.json({ error: "unauthenticated" }, { status: 401, headers });
  const { locationId } = await params;
  const result = await apiRequest<KitchenBoard>(`/v1/locations/${encodeURIComponent(locationId)}/kitchen-board`, { token });
  return result.ok
    ? Response.json(result.data, { headers })
    : Response.json({ error: result.code }, { status: result.status || 503, headers });
}
