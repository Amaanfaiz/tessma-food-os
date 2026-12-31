import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CancelOrder } from "@/components/staff/CancelOrder";
import { PageHeader } from "@/components/staff/PageHeader";
import { TakePayment } from "@/components/staff/TakePayment";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { DiscountLines } from "@/components/ui/DiscountLines";
import { Price } from "@/components/ui/Price";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { takenOffOrder } from "@/lib/loyalty";
import { packingText } from "@/lib/packing";
import { arrivalTime, slotDay, slotTime } from "@/lib/collection-text";
import { canCancel, DELIVERY_PROBLEMS, originText, statusLabel, type OrderDetail } from "@/lib/order-types";
import type { StaffMessage } from "@/lib/messages";
import { requireStaff, staffGet, unwrap } from "@/lib/session";
import { runsKitchens } from "@/lib/staff-roles";

/** "Paid in cash", "Refunded (simulated)", "Not paid yet", "Held on the card until accepted" */
function paymentText({ paymentStatus, paymentMethod, paymentSimulated, cancellation, openTable }: OrderDetail): string {
  if (paymentStatus === "pending" && paymentMethod === null) {
    if (cancellation) return "Never paid";
    return openTable ? "On the table’s bill" : "Not paid yet";
  }
  if (paymentStatus === "authorized" && !cancellation) return "Held on the card until accepted";
  if (paymentStatus === "authorized" && cancellation?.refunded) return "Released: it was only held on the card";
  if (paymentStatus !== "succeeded" && paymentStatus !== "authorized") return paymentStatus === null ? "None" : { pending: "Not finished", failed: "Declined" }[paymentStatus];
  return `${cancellation?.refunded ? "Refunded" : "Paid"} ${{ online: paymentSimulated ? "(simulated)" : "by card, online", cash: "in cash", card: "on the card machine" }[paymentMethod ?? "online"]}`;
}

export default function StaffOrderPage({ params, searchParams }: PageProps<"/staff/orders/[orderId]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading order…" rows={4} />}>
      <Order params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Order({ params, searchParams }: Pick<PageProps<"/staff/orders/[orderId]">, "params" | "searchParams">) {
  const [{ orderId }, { cancel }] = await Promise.all([params, searchParams]);
  const result = await staffGet<OrderDetail>(`/v1/orders/${encodeURIComponent(orderId)}`);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  const order = unwrap(result);
  const { me } = await requireStaff();
  // For complaints, so not for kitchen staff. The rest of the page still works without them.
  const messages = order.delivery && runsKitchens(me.user.role) ? await staffGet<StaffMessage[]>(`/v1/orders/${encodeURIComponent(orderId)}/messages`) : null;
  const when = (iso: string) => `${slotTime(iso, order.timeZone)}, ${slotDay(iso, order.timeZone)}`;
  const { delivery } = order;
  const status = statusLabel(order.status, delivery !== null);
  const facts = [
    ...(delivery
      ? [
          ["Deliver", `${arrivalTime(delivery, order.timeZone)}, ${slotDay(delivery.from, order.timeZone)}`],
          ["Address", [delivery.line1, delivery.line2, delivery.city, delivery.postcode].filter(Boolean).join(", ")],
          ...(delivery.note ? [["Note for driver", delivery.note]] : []),
          ["Ready by", when(order.collectionAt)],
          ...(order.driverName ? [["Driver", order.driverName]] : []),
          ...(order.deliveryProblem ? [["Brought back", DELIVERY_PROBLEMS[order.deliveryProblem]]] : []),
        ]
      : [[order.channel === "online" ? "Collect" : "Ready by", when(order.collectionAt)]]),
    ...(originText(order) ? [["Order", originText(order)]] : []),
    ["Kitchen", order.locationName],
    ...(order.customerName ? [["Customer", order.customerName]] : []),
    ...(order.customerPhone ? [["Phone", order.customerPhone]] : []),
    ...(packingText(order) ? [["Pack", packingText(order)]] : []),
    ["Payment", paymentText(order)],
  ];
  return (
    <>
      <PageHeader title={`Order ${order.reference}`} back={{ href: "/staff/orders", label: "Orders" }}>
        <Badge tone={status.tone}>{status.label}</Badge>
      </PageHeader>
      {order.allergies && (
        <p className="break-words rounded-md border-2 border-danger-600 bg-danger-50 px-4 py-3 text-lg font-bold text-danger-700">Allergy: {order.allergies}</p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="sr-only">Details</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-ink">
            {facts.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-ink-muted">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-xl font-bold text-ink">History</h2>
          <ol className="flex flex-col gap-2 text-ink">
            {order.history.map((h, i) => (
              <li key={i} className="flex justify-between gap-4">
                <span>
                  <span className="font-medium">
                    {h.undone && "Undone: back to "}
                    {statusLabel(h.status, delivery !== null).label}
                  </span>
                  <span className="text-ink-muted"> · {h.by ?? (h.status === "accepted" ? "Automatic" : h.status === "cancelled" && order.cancellation ? "Customer" : "Checkout")}</span>
                </span>
                <span className="text-right text-sm text-ink-muted">{when(h.at)}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
      {messages && !messages.ok && <ErrorState title="We couldn’t load the messages with the driver">Reload the page to try again.</ErrorState>}
      {messages?.ok && messages.data.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-xl font-bold text-ink">Messages with the driver</h2>
          <ol className="flex flex-col gap-2 text-ink">
            {messages.data.map((m) => (
              <li key={m.id}>
                <p className="text-sm text-ink-muted">
                  {m.from === "customer" ? `Customer to ${m.driverName}` : m.driverName} · {when(m.at)}
                </p>
                <p className="break-words">{m.text}</p>
              </li>
            ))}
          </ol>
        </Card>
      )}
      {order.messages.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-xl font-bold text-ink">Messages from the kitchen</h2>
          <ol className="flex flex-col gap-2 text-ink">
            {order.messages.map((m) => (
              <li key={m.id}>
                <p className="text-sm text-ink-muted">{when(m.at)}</p>
                <p className="break-words">{m.text}</p>
              </li>
            ))}
          </ol>
        </Card>
      )}
      <section aria-labelledby="dishes-heading" className="flex flex-col gap-3">
        <h2 id="dishes-heading" className="text-xl font-bold text-ink">
          Dishes
        </h2>
        <ul className="flex flex-col gap-2">
          {order.lines.map((line) => (
            <li key={line.id}>
              <Card className="flex justify-between gap-4">
                <div className="text-ink">
                  <p className="font-semibold">
                    {line.quantity} × {line.name}
                  </p>
                  {line.options.length > 0 && <p>{line.options.join(", ")}</p>}
                  {line.note && <p className="break-words font-medium">Note: {line.note}</p>}
                  <p className="text-sm text-ink-muted">
                    {line.brandName} · {line.stationName ?? "No station"}
                  </p>
                </div>
                <Price pence={line.lineTotalPence} />
              </Card>
            </li>
          ))}
        </ul>
        <DiscountLines subtotalPence={order.subtotalPence} taken={takenOffOrder(order)} deliveryPence={delivery?.feePence} />
        <p className="flex justify-between text-lg font-semibold text-ink">
          Total <Price pence={order.totalPence} />
        </p>
        <p className="text-sm text-ink-muted">
          Includes VAT of <Price pence={order.vatPence} />.
        </p>
      </section>
      {order.cancelRequest && (
        <Card className="flex flex-col gap-1 text-ink">
          <h2 className="text-xl font-bold">The customer asked to cancel</h2>
          <p className="text-sm text-ink-muted">{when(order.cancelRequest.at)}</p>
          <p className="break-words">“{order.cancelRequest.reason}”</p>
          <p className="font-semibold">{order.cancellation ? "It was cancelled." : order.cancelRequest.declined ? "The kitchen said no." : "Not answered yet. Answer on the kitchen’s screen, or cancel it below."}</p>
        </Card>
      )}
      {order.openTable && !order.cancellation && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-ink">The guests at table {order.tableLabel} haven’t paid yet.</p>
          <Link href={`/staff/tables/${order.openTable.locationId}/${order.openTable.tableId}`} className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline">
            Open the table
          </Link>
        </Card>
      )}
      {order.unpaid && canCancel(order.status) && <TakePayment key={`pay-${order.id}`} id={order.id} totalPence={order.totalPence} />}
      <CancelOrder
        key={order.id}
        id={order.id}
        status={order.status}
        totalPence={order.totalPence}
        customerPhone={order.customerPhone}
        cancellation={order.cancellation}
        paymentMethod={order.paymentMethod} paymentSimulated={order.paymentSimulated} startOpen={cancel === "1"} asked={order.cancelRequest?.declined === false} />
    </>
  );
}
