import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { customerSignOutAction } from "@/app/account/actions";
import { CustomerPasswordForm, DeleteAccountForm, DetailsForm } from "@/components/storefront/AccountForms";
import { EmptyCard } from "@/components/storefront/EmptyCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Price } from "@/components/ui/Price";
import { LoadingState } from "@/components/ui/states";
import { slotDay, slotTime } from "@/lib/collection-text";
import { CUSTOMER_SIGN_IN_PATH, type CustomerOrders } from "@/lib/customer";
import { customerGet, requireCustomer } from "@/lib/customer-session";
import { STATUS_TEXT } from "@/lib/order-status-text";

type Props = PageProps<"/account">;

export default function AccountPage(props: Props) {
  return (
    <Suspense fallback={<LoadingState label="Loading your account…" />}>
      <Account {...props} />
    </Suspense>
  );
}

async function Account({ searchParams }: Props) {
  const customer = await requireCustomer();
  const { cursor } = await searchParams;
  const result = await customerGet<CustomerOrders>(`/orders${typeof cursor === "string" ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
  if (!result.ok) {
    if (result.status === 401) redirect(CUSTOMER_SIGN_IN_PATH);
    if (result.status === 400) redirect("/account"); // an address that was changed by hand
    throw new Error(result.message);
  }
  const { orders, nextCursor } = result.data;
  return (
    <div className="flex max-w-xl flex-col gap-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold break-words text-ink">Hello, {customer.name}</h1>
          <p className="mt-1 break-words text-ink-muted">{customer.email}</p>
        </div>
        <form action={customerSignOutAction}>
          <Button type="submit" variant="secondary">
            Sign out
          </Button>
        </form>
      </header>

      <section aria-labelledby="orders-title" className="flex flex-col gap-3">
        <h2 id="orders-title" className="text-xl font-bold text-ink">
          Your orders
        </h2>
        {orders.length === 0 ? (
          <EmptyCard icon="bag" title={cursor ? "No older orders" : "No orders yet"}>
            Orders you make while signed in appear here.
          </EmptyCard>
        ) : (
          <ul className="flex flex-col gap-3">
            {orders.map((o) => (
              <li key={o.id}>
                <Card className="relative flex flex-col gap-1 hover:border-border-strong">
                  <p className="flex items-baseline justify-between gap-4 font-semibold text-ink">
                    <Link href={`/order/${o.location.slug}/orders/${o.id}`} className="after:absolute after:inset-0 after:rounded-lg">
                      Order {o.reference}
                    </Link>
                    <Price pence={o.totalPence} />
                  </p>
                  <p className="text-ink">{o.lines.map((l) => `${l.quantity} × ${l.name}`).join(", ")}</p>
                  <p className="text-sm text-ink-muted">
                    {STATUS_TEXT[o.status].title} · {o.location.name}, {slotTime(o.collectionAt, o.location.timeZone)}, {slotDay(o.collectionAt, o.location.timeZone)}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        )}
        {nextCursor && (
          <Link href={`/account?cursor=${nextCursor}`} className="inline-flex min-h-11 items-center self-start font-semibold text-primary-700 underline">
            Older orders
          </Link>
        )}
      </section>

      <section aria-labelledby="details-title">
        <Card className="flex flex-col gap-4 p-6">
          <h2 id="details-title" className="text-xl font-bold text-ink">
            Your details
          </h2>
          <DetailsForm key={customer.id} customer={customer} />
        </Card>
      </section>

      <details className="rounded-lg border border-border bg-surface p-6">
        <summary className="min-h-6 cursor-pointer font-semibold text-ink">Change password</summary>
        <div className="pt-4">
          <CustomerPasswordForm />
        </div>
      </details>

      <details className="rounded-lg border border-border bg-surface p-6">
        <summary className="min-h-6 cursor-pointer font-semibold text-ink">Delete account</summary>
        <div className="flex flex-col gap-4 pt-4">
          <p className="text-pretty text-ink">
            This can’t be undone. Your account and saved details are deleted. The kitchen keeps its record of past orders, with the name and phone number you gave for
            them.
          </p>
          <DeleteAccountForm />
        </div>
      </details>
    </div>
  );
}
