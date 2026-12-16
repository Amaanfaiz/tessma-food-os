import Link from "next/link";

/** Any address that isn't a page. Customers and staff can both end up here. */
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 bg-canvas px-6 py-16">
      <h1 className="text-3xl font-bold text-ink">Page not found</h1>
      <p className="text-ink-muted">That address doesn’t lead anywhere. It may be mistyped, or the page may have moved.</p>
      <ul className="flex flex-wrap gap-6 font-semibold text-primary-700 underline">
        <li>
          <Link href="/order">Order food</Link>
        </li>
        <li>
          <Link href="/staff">Staff area</Link>
        </li>
      </ul>
    </main>
  );
}
