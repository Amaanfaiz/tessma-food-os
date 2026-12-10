import { Suspense } from "react";
import { connection } from "next/server";
import { getApiHealth, getBrands } from "@/lib/api";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-16">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary-700">
          Phase 1 · Day 3
        </p>
        <h1 className="text-3xl font-bold text-ink">Tessma Food OS</h1>
        <p className="text-ink-muted">
          One ordering and kitchen platform for every brand, from customer basket to kitchen
          acceptance.
        </p>
      </header>

      <section aria-labelledby="brands-heading" className="flex flex-col gap-3">
        <h2 id="brands-heading" className="text-lg font-semibold text-ink">
          Launch brands (Altrincham kitchen)
        </h2>
        <Suspense fallback={<p className="text-ink-muted">Loading brands…</p>}>
          <BrandList />
        </Suspense>
      </section>

      <section aria-labelledby="status-heading" className="flex flex-col gap-3">
        <h2 id="status-heading" className="text-lg font-semibold text-ink">
          System status
        </h2>
        <Suspense fallback={<p className="text-ink-muted">Checking the API…</p>}>
          <ApiStatus />
        </Suspense>
      </section>
    </main>
  );
}

async function ApiStatus() {
  await connection(); // check on every request, never at build time
  const health = await getApiHealth();
  return health.ok ? (
    <p role="status" className="rounded-md bg-success-50 px-4 py-3 text-success-700">
      API is up (checked {new Date(health.time).toLocaleTimeString("en-GB")}).
    </p>
  ) : (
    <p role="alert" className="rounded-md bg-danger-50 px-4 py-3 text-danger-600">
      {health.reason}. Start it with <code className="font-mono">npm run dev:api</code>.
    </p>
  );
}

async function BrandList() {
  await connection();
  const result = await getBrands();
  if (!result.ok) {
    return (
      <p role="alert" className="rounded-md bg-danger-50 px-4 py-3 text-danger-600">
        {result.reason}.
      </p>
    );
  }
  if (result.brands.length === 0) {
    return <p className="text-ink-muted">No brands yet. Run <code className="font-mono">npm run db:seed</code>.</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {result.brands.map((brand) => (
        <li
          key={brand.id}
          className="rounded-md border-l-4 bg-white px-4 py-3 shadow-sm"
          style={{ borderLeftColor: brand.primaryColor }}
        >
          <p className="font-semibold text-ink">{brand.name}</p>
          <p className="text-sm text-ink-muted">{brand.description}</p>
        </li>
      ))}
    </ul>
  );
}
