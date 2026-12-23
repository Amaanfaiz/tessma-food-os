"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { searchCustomersAction } from "@/app/staff/customer-actions";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { TextField } from "@/components/ui/TextField";
import { dateText, offersText, type CustomerPage, type ViewKey } from "@/lib/customer-list";
import { formatPence } from "@/lib/money";

/** The names searched for stay in the page, out of the address bar and the browser's history. */
export function CustomerList({ view, label, first, timeZone }: { view: ViewKey; label: string; first: CustomerPage; timeZone: string }) {
  const [found, setFound] = useState({ search: "", customers: first.customers, nextCursor: first.nextCursor });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { search, customers, nextCursor } = found;

  const load = (text: string, cursor?: string) =>
    start(async () => {
      const result = await searchCustomersAction({ view, search: text, cursor }).catch(() => ({ ok: false as const, message: "We couldn’t search just now. Please try again." }));
      if (!result.ok) return setError(result.message);
      const { page } = result;
      setError(null);
      setFound((f) => ({ search: text, customers: cursor ? [...f.customers, ...page.customers] : page.customers, nextCursor: page.nextCursor }));
    });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    load(String(new FormData(event.currentTarget).get("search") ?? "").trim());
  };
  const count = `${customers.length}${nextCursor ? " or more" : ""} ${customers.length === 1 && !nextCursor ? "customer" : "customers"}`;

  return (
    <div className="flex flex-col gap-4">
      <form role="search" onSubmit={submit} className="flex max-w-xl flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <TextField label="Name, email or phone" name="search" type="search" autoComplete="off" maxLength={100} />
        </div>
        <Button type="submit" loading={pending} loadingLabel="Searching…">
          Search
        </Button>
      </form>
      {error && <ErrorState title={error} />}
      <p role="status" className="text-ink-muted">
        {search ? `${count} for “${search}”` : count}
      </p>
      {customers.length === 0 ? (
        <EmptyState title={search ? "Nobody found" : "Nobody here yet"}>
          {search ? "Check the spelling, or look under Everyone. Someone who ordered without an account isn’t listed." : "Customers appear here once they have an account."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-ink">
            <caption className="sr-only">{label}</caption>
            <thead className="border-b border-border text-sm text-ink-muted">
              <tr>
                {["Customer", "Phone", "Orders", "Spent", "Last order", "Offers"].map((h) => (
                  <th key={h} scope="col" className={cx("px-4 py-3 font-semibold whitespace-nowrap", (h === "Orders" || h === "Spent") && "text-right")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-b border-border align-top last:border-0">
                  <th scope="row" className="px-4 py-2 font-normal">
                    <Link href={`/staff/customers/${c.id}`} className="inline-flex min-h-6 items-center font-semibold text-primary-700 underline">
                      {c.name}
                    </Link>
                    <span className="block text-sm text-ink-muted">{c.email}</span>
                  </th>
                  <td className="px-4 py-3 whitespace-nowrap">{c.phone ?? "Not given"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{c.orders.toLocaleString("en-GB")}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatPence(c.spentPence)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{c.lastOrderAt ? dateText(c.lastOrderAt, timeZone) : "Never"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{offersText(c.offers)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {nextCursor && (
        <div>
          <Button variant="secondary" loading={pending} loadingLabel="Loading…" onClick={() => load(search, nextCursor)}>
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}
