import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui/Card";
import { Price } from "@/components/ui/Price";
import { LoadingState } from "@/components/ui/states";
import { slotDay, slotTime } from "@/lib/collection-text";
import { getCustomerOrder } from "@/lib/storefront";
import type { OrderStatus } from "@/lib/storefront-types";

// The address is the only key to this page: keep it out of search engines and other sites' logs.
export const metadata: Metadata = { title: "Your order", robots: { index: false }, referrer: "no-referrer" };

const STATUS: Record<OrderStatus, { title: string; text: string }> = {
  pending_payment: { title: "Waiting for payment", text: "We haven’t confirmed the payment yet." },
  placed: { title: "Order placed", text: "The kitchen has your order." },
  accepted: { title: "Order accepted", text: "The kitchen has accepted your order." },
  preparing: { title: "Being prepared", text: "The kitchen is cooking your order." },
  ready: { title: "Ready to collect", text: "Your order is ready." },
  completed: { title: "Collected", text: "Enjoy your meal." },
  cancelled: { title: "Order cancelled", text: "This order won’t be cooked." },
};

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
  const { location } = order;
  const status = STATUS[order.status];
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold text-ink">{status.title}</h1>
        <p className="text-ink-muted">{status.text}</p>
      </header>
      <Card className="flex flex-col gap-4">
        <div>
          <p className="text-sm text-ink-muted">Say this code when you collect</p>
          <p className="text-3xl font-bold tracking-widest text-ink">{order.reference}</p>
        </div>
        <div>
          <p className="text-sm text-ink-muted">Collect at</p>
          <p className="text-xl font-semibold text-ink">
            {slotTime(order.collectionAt, location.timeZone)}, {slotDay(order.collectionAt, location.timeZone)}
          </p>
          <p className="text-ink">
            {location.name}, {location.addressLine1}, {location.city} {location.postcode}
          </p>
        </div>
      </Card>
      <section aria-labelledby="items-title" className="flex flex-col gap-3">
        <h2 id="items-title" className="text-xl font-bold text-ink">
          Your order
        </h2>
        <ul className="flex flex-col gap-2">
          {order.lines.map((line, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span>
                {line.quantity} × {line.name}
                <span className="block text-sm text-ink-muted">{[line.brandName, ...line.options].join(" · ")}</span>
              </span>
              <Price pence={line.lineTotalPence} className="font-normal" />
            </li>
          ))}
        </ul>
        <p className="flex justify-between border-t border-border pt-3 text-lg font-semibold">
          Total <Price pence={order.totalPence} />
        </p>
        <p className="text-sm text-ink-muted">
          Includes VAT of <Price pence={order.vatPence} className="font-normal" />. Test payment: no money was taken.
        </p>
      </section>
      <Link href={`/order/${location.slug}`} className="inline-flex min-h-11 items-center self-start text-primary-700 underline">
        Order something else
      </Link>
    </div>
  );
}
