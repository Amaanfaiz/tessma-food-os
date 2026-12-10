import { Suspense } from "react";
import { connection } from "next/server";
import { getApiHealth } from "@/lib/api";

// Phase-1 launch brands (synthetic placeholders until the brand module on Day 4).
const BRANDS = ["BUNMOB", "CHICKWAVE", "BIRYANISM", "BCH"];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-16">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">
          Phase 1 · Day 1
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
        <ul className="flex flex-wrap gap-2">
          {BRANDS.map((brand) => (
            <li
              key={brand}
              className="rounded-full border border-border-strong px-3 py-1 text-sm font-medium text-ink"
            >
              {brand}
            </li>
          ))}
        </ul>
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
