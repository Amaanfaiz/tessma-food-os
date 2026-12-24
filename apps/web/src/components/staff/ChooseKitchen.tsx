import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/states";
import type { Location } from "@/lib/api";
import { staffGet, unwrap } from "@/lib/session";
import { PageHeader } from "./PageHeader";

/** Which kitchen to open a screen for. With only one there is nothing to choose. */
export async function ChooseKitchen({ screen }: { screen: "kitchen" | "till" | "tables" }) {
  const kitchens = unwrap(await staffGet<Location[]>("/v1/locations")).filter((l) => l.isActive);
  if (kitchens.length === 1) redirect(`/staff/${screen}/${kitchens[0].id}`);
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
                <Link href={`/staff/${screen}/${l.id}`} className="inline-flex min-h-11 items-center text-lg font-semibold text-primary-700 underline">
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
