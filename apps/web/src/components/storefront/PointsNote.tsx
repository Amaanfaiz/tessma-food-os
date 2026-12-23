import { pointsText } from "@/lib/loyalty";
import { formatPence } from "@/lib/money";
import type { PricedBasket } from "@/lib/storefront-types";

/** What this basket means for someone's points. Nothing where there is no loyalty. */
export function PointsNote({ basket: { points, pointsToEarn } }: { basket: PricedBasket }) {
  if (pointsToEarn === 0) return null;
  return (
    <p className="rounded-md bg-primary-50 px-4 py-2 text-sm text-ink">
      {points === null ? `Sign in or create an account at checkout to earn ${pointsText(pointsToEarn)}.` : `You’ll earn ${pointsText(pointsToEarn)} with this order.`}
      {points !== null && points.canUse > 0 && ` You can use ${pointsText(points.canUse)} at checkout for ${formatPence(points.canUsePence)} off.`}
    </p>
  );
}
