import { Suspense, type ReactNode } from "react";
import { PointList, SplitPage } from "@/components/ui/SplitPage";
import { getPerks } from "@/lib/customer-session";
import { accountPoints } from "@/lib/loyalty";

type Page = "sign-in" | "sign-up";

/** The frame around the customer's sign-in and sign-up forms. */
export function AccountEntry({ page, title, children }: { page: Page; title: string; children: ReactNode }) {
  return (
    <SplitPage
      badge="Tessma kitchens"
      badgeHref="/order"
      title={title}
      picture="food.svg"
      points={
        // The space is kept, so nothing jumps when the reasons arrive.
        <Suspense fallback={<div className="min-h-31" />}>
          <Reasons page={page} />
        </Suspense>
      }
      after="This is a demo. Nothing is cooked or charged."
    >
      {children}
    </SplitPage>
  );
}

async function Reasons({ page }: { page: Page }) {
  return <PointList points={accountPoints(await getPerks(), page)} className="min-h-31" />;
}
