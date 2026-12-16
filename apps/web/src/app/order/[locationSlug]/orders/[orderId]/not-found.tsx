import Link from "next/link";

export default function CustomerOrderNotFound() {
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1 className="text-3xl font-bold text-ink">We couldn’t find that order</h1>
      <p className="text-ink-muted">Check that you have the whole link. If you have already ordered, ask at the kitchen with your name.</p>
      <Link href="/order" className="font-semibold text-primary-700 underline">
        See all our kitchens
      </Link>
    </div>
  );
}
