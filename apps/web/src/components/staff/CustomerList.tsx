"use client";

import { useState, useTransition, type FormEvent } from "react";
import { searchCustomersAction } from "@/app/staff/customer-actions";
import { Button } from "@/components/ui/Button";
import { Cell, DataRow, DataTable } from "@/components/ui/DataTable";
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
        <DataTable
          caption={label}
          columns={[{ label: "Customer" }, { label: "Phone" }, { label: "Orders", right: true }, { label: "Spent", right: true }, { label: "Last order" }, { label: "Offers" }]}
        >
          {customers.map((c) => (
            <DataRow key={c.id} href={`/staff/customers/${c.id}`} title={c.name} below={c.email}>
              <Cell nowrap>{c.phone ?? "Not given"}</Cell>
              <Cell right>{c.orders.toLocaleString("en-GB")}</Cell>
              <Cell right>{formatPence(c.spentPence)}</Cell>
              <Cell nowrap>{c.lastOrderAt ? dateText(c.lastOrderAt, timeZone) : "Never"}</Cell>
              <Cell nowrap>{offersText(c.offers)}</Cell>
            </DataRow>
          ))}
        </DataTable>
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
