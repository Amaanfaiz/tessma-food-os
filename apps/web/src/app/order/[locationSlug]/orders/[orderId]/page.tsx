import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FeedbackForm } from "@/components/storefront/FeedbackForm";
import { OrderStatusView } from "@/components/storefront/OrderStatusView";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DiscountLines } from "@/components/ui/DiscountLines";
import { Price } from "@/components/ui/Price";
import { LoadingState } from "@/components/ui/states";
import { arrivalTime, slotDay, slotTime } from "@/lib/collection-text";
import { formatPence } from "@/lib/money";
import { CANCELLED_TEXT } from "@/lib/order-status-text";
import { takenOffOrder } from "@/lib/loyalty";
import { getCustomerOrder } from "@/lib/storefront";

// The address is the only key to this page: keep it out of search engines and other sites' logs.
export const metadata: Metadata = { title: "Your order", robots: { index: false }, referrer: "no-referrer" };

export default function OrderPage({ params }: PageProps<"/order/[locationSlug]/orders/[orderId]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading your order…" />}>
      <OrderDetail params={params} />
    </Suspense>
  );
}

async function OrderDetail({ params }: { params: Promise<{ locationSlug: string; orderId: string }> }) {
  const { locationSlug, orderId } = await params;
  const order = await getCustomerOrder(orderId);
  if (!order || order.location.slug !== locationSlug) notFound();
  const { location, delivery } = order;
  // Staff, or a busy kitchen, may have given it another time since it was ordered.
  const arrives = delivery && (order.expected ?? delivery);
  const collect = order.expected?.from ?? order.collectionAt;
  const cancelled = order.steps.find((s) => s.status === "cancelled");
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <OrderStatusView
        key={order.id}
        locationSlug={location.slug}
        orderId={order.id}
        initial={order.status}
        initialSteps={order.steps}
        initialExpected={order.expected}
        isDelivery={delivery !== null}
        pointsEarned={order.pointsEarned}
        initialMessages={order.driverMessages}
        initialKitchenMessages={order.kitchenMessages}
        timeZone={location.timeZone}
        feedback={<FeedbackForm orderId={order.id} sent={order.feedbackSent} />}
      >
        {order.cancellation ? (
          <Card className="flex flex-col gap-2 p-6 text-ink">
            <p>{CANCELLED_TEXT[order.cancellation.reason]}</p>
            <p className="font-semibold">
              {order.cancellation.refunded ? `We’ve refunded ${formatPence(order.totalPence)}.` : `Your refund of ${formatPence(order.totalPence)} is on its way.`}
            </p>
            <p className="text-sm text-ink-muted">
              Order {order.reference} at {location.name}{cancelled && `, cancelled at ${slotTime(cancelled.at, location.timeZone)}`}.
              {(order.discount || order.rewardsPence > 0) && " Points or a code you used can be used again."}
            </p>
          </Card>
        ) : (
          <Card className="flex flex-col gap-4 p-6 group-data-ready/order:border-2 group-data-ready/order:border-success-700">
            <div>
              <p className="font-semibold text-ink-muted">{delivery ? "Your order code" : "Say this code when you collect"}</p>
              {/* The plain font, not the serif: this is read out loud at the counter. */}
              <p className="pt-1 text-[2.5rem] leading-none font-bold tracking-widest text-ink tabular-nums">{order.reference}</p>
            </div>
            <div className="flex flex-col gap-1 border-t border-border pt-4">
              {delivery ? (
                <>
                  <p className="font-semibold text-ink">
                    Arrives {arrivalTime(arrives ?? delivery, location.timeZone)}, {slotDay((arrives ?? delivery).from, location.timeZone)}
                  </p>
                  {/* Not the whole address: anyone with the link can open this page. */}
                  <p className="text-sm text-ink-muted">
                    From {location.name} to your address in {delivery.postcode}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-ink">
                    Collect at {slotTime(collect, location.timeZone)}, {slotDay(collect, location.timeZone)}
                  </p>
                  <p className="text-sm text-ink-muted">
                    {location.name}, {location.addressLine1}, {location.city} {location.postcode}
                  </p>
                </>
              )}
            </div>
          </Card>
        )}
      </OrderStatusView>
      <Card role="group" aria-labelledby="items-title" className="flex flex-col gap-3">
        <h2 id="items-title" className="text-xl font-bold text-ink">
          Your order
        </h2>
        <ul className="divide-y divide-border border-b border-border">
          {order.lines.map((line, i) => (
            <li key={i} className="flex items-baseline justify-between gap-4 py-2 text-ink">
              <span>
                {line.quantity} × {line.name} ({[line.brandName, ...line.options].join(" · ")})
              </span>
              <Price pence={line.lineTotalPence} />
            </li>
          ))}
        </ul>
        <DiscountLines subtotalPence={order.subtotalPence} taken={takenOffOrder(order)} deliveryPence={delivery?.feePence} />
        <p className="flex items-baseline justify-between gap-4 font-heading text-lg font-semibold text-ink">
          Total <Price pence={order.totalPence} weight="bold" className="text-xl" />
        </p>
        <p className="text-sm text-ink-muted">
          Includes VAT of <Price pence={order.vatPence} weight="normal" />. Test payment: no money was taken.
        </p>
      </Card>
      <Link href={`/order/${location.slug}`} className={buttonClass({ variant: "secondary", fullWidth: true })}>
        Order something else
      </Link>
    </div>
  );
}
