import Link from "next/link";
import { EmptyState } from "@/components/ui/states";

export default function OrderNotFound() {
  return (
    <div className="flex flex-col gap-4">
      <EmptyState title="We couldn’t find that menu">It may have moved, or this kitchen isn’t serving it right now.</EmptyState>
      <Link href="/order" className="font-semibold text-primary-700 underline">
        See all our kitchens
      </Link>
    </div>
  );
}
