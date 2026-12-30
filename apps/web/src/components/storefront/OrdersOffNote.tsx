import { Icon } from "@/components/ui/Icon";
import { slotTime } from "@/lib/collection-text";
import type { StorefrontLocation } from "@/lib/storefront-types";

/** "Please try again after 18:20." The kitchen may close before that, so it promises nothing. */
export const tryAgainText = ({ ordersOff, timeZone }: Pick<StorefrontLocation, "ordersOff" | "timeZone">) =>
  ordersOff?.until ? `Please try again after ${slotTime(ordersOff.until, timeZone)}.` : "Please try again later.";

/** The kitchen takes no online orders for now (ADR 0035). Nothing while it does. */
export function OrdersOffNote({ location, basket = false }: { location: Pick<StorefrontLocation, "ordersOff" | "timeZone">; /** Says that the basket is kept. */ basket?: boolean }) {
  if (!location.ordersOff) return null;
  return (
    <div role="status" className="flex gap-3 rounded-lg bg-warning-50 p-4 text-warning-800">
      <Icon name="alert" className="mt-0.5 size-6 shrink-0" />
      <div className="min-w-0">
        <p className="text-lg font-semibold">Not taking orders right now</p>
        <p>
          {tryAgainText(location)} {basket ? "Your basket is saved on this device." : "You can still look at the menus."}
        </p>
      </div>
    </div>
  );
}
