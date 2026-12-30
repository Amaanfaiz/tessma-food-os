import { getCustomerOrder } from "@/lib/storefront";

/** What an open order page keeps asking for. The status with its times, and the messages: nothing else on the page can change. */
export async function GET(_request: Request, { params }: RouteContext<"/order/[locationSlug]/orders/[orderId]/status">) {
  const { locationSlug, orderId } = await params;
  const headers = { "Cache-Control": "no-store" };
  try {
    const order = await getCustomerOrder(orderId);
    if (!order || order.location.slug !== locationSlug) return Response.json({ error: "not_found" }, { status: 404, headers });
    return Response.json({ status: order.status, steps: order.steps, expected: order.expected, driverMessages: order.driverMessages, kitchenMessages: order.kitchenMessages }, { headers });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503, headers });
  }
}
