import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/staff/PageHeader";
import { Card } from "@/components/ui/Card";
import { EmptyState, LoadingState } from "@/components/ui/states";
import type { Location } from "@/lib/api";
import { staffGet, unwrap } from "@/lib/session";

export default function KitchenPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading kitchens…" />}>
      <ChooseKitchen />
    </Suspense>
  );
}

async function ChooseKitchen() {
  const kitchens = unwrap(await staffGet<Location[]>("/v1/locations")).filter((l) => l.isActive);
  if (kitchens.length === 1) redirect(`/staff/kitchen/${kitchens[0].id}`);
  return (
    <>
      <PageHeader title="Choose a kitchen" />
      {kitchens.length === 0 ? (
        <EmptyState title="No kitchen to open">An admin can add a location, or give you access to one under Team.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {kitchens.map((l) => (
            <li key={l.id}>
              <Card>
                <Link href={`/staff/kitchen/${l.id}`} className="inline-flex min-h-11 items-center text-lg font-semibold text-primary-700 underline">
                  {l.name}
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
