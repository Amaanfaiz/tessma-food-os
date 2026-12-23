import Link from "next/link";

export default function QuoteNotFound() {
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1 className="text-3xl font-bold text-ink">We couldn’t find that quote</h1>
      <p className="text-ink-muted">Check that you have the whole link, or ask the person who sent it.</p>
      <Link href="/catering" className="font-semibold text-primary-700 underline">
        Ask about catering
      </Link>
    </div>
  );
}
