import Link from "next/link";
import { EmptyCard } from "@/components/storefront/EmptyCard";

export default function OrderNotFound() {
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <EmptyCard icon="shop" title="We couldn’t find that menu">
        It may have moved, or this kitchen isn’t serving it right now.
      </EmptyCard>
      <Link href="/order" className="font-semibold text-primary-700 underline">
        See all our kitchens
      </Link>
    </div>
  );
}
