import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/Card";
import { LoadingState } from "@/components/ui/states";
import type { Brand, Location } from "@/lib/api";
import { requireStaff, staffGet, unwrap } from "@/lib/session";

export default function StaffHome() {
  return (
    <Suspense fallback={<LoadingState label="Loading overview…" rows={2} />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const { me } = await requireStaff();
  const [brands, locations] = await Promise.all([staffGet<Brand[]>("/v1/brands"), staffGet<Location[]>("/v1/locations")]);
  const activeBrands = unwrap(brands).filter((b) => b.isActive).length;
  const activeLocations = unwrap(locations).filter((l) => l.isActive).length;
  return (
    <>
      <header>
        <h1 className="text-3xl font-bold text-ink">Hello, {me.user.name}</h1>
        <p className="mt-1 text-ink-muted">
          {me.user.role === "admin"
            ? "As an admin you can manage brands and locations. Menus arrive on Day 5."
            : "As kitchen staff you can see brands and locations. The kitchen display arrives on Day 9."}
        </p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <p className="text-3xl font-bold text-ink">{activeBrands}</p>
          <Link href="/staff/brands" className="font-semibold text-primary-700 underline">
            Active brands
          </Link>
        </Card>
        <Card className="p-5">
          <p className="text-3xl font-bold text-ink">{activeLocations}</p>
          <Link href="/staff/locations" className="font-semibold text-primary-700 underline">
            Active locations
          </Link>
        </Card>
      </div>
    </>
  );
}
