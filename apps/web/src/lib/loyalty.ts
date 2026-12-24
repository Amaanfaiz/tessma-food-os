import { formatPence, parsePounds, penceToInput } from "./money";
import type { Point } from "@/components/ui/SplitPage";
import type { CustomerOrder, OfferKind, PricedBasket } from "./storefront-types";

/** The rules an admin sets. 0 percent = that offer is off. */
export type LoyaltyRules = {
  isActive: boolean;
  pointsPerPound: number;
  rewardPoints: number;
  rewardPence: number;
  birthdayPercent: number;
  birthdayDaysAround: number;
  nthOrder: number;
  nthOrderPercent: number;
};
/** What joining brings, for people without an account yet. null = no such offer. */
export type Perks = {
  pointsPerPound: number;
  birthdayPercent: number | null;
  nthOrder: { every: number; percent: number } | null;
};
/** A customer's own rewards. */
export type RewardsView = {
  pointsPerPound: number;
  rewardPoints: number;
  rewardPence: number;
  balance: number;
  offer: { kind: OfferKind; percent: number } | null;
  /** ordersToGo 1 = the next order. */
  nthOrder: { every: number; percent: number; ordersToGo: number } | null;
  birthdayPercent: number;
};

/** "1,250 points", "1 point" */
export const pointsText = (n: number) => `${n.toLocaleString("en-GB")} ${Math.abs(n) === 1 ? "point" : "points"}`;

export const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
};

/** Up to three reasons for an account. Rewards are only promised while they are switched on. */
export function accountPoints(perks: Perks | null, page: "sign-in" | "sign-up"): Point[] {
  const points: Point[] = [];
  if (perks) points.push({ icon: "star", text: "Earn points on every order" });
  if (perks?.birthdayPercent && page === "sign-up") points.push({ icon: "cake", text: "A birthday treat every year" });
  if (perks?.nthOrder && page === "sign-up") points.push({ icon: "gift", text: `Something extra on every ${ordinal(perks.nthOrder.every)} order` });
  points.push({ icon: "bolt", text: "Check out faster" }, { icon: "receipt", text: "See your past orders" });
  return points.slice(0, 3);
}

type Taken = { label: string; amountPence: number };

/** Everything that makes a basket cheaper, in the order it is taken off. */
export const takenOff = ({ discount, discountPence, offer, points }: PricedBasket): Taken[] =>
  [
    { label: `Discount (${discount?.code ?? ""})`, amountPence: discountPence },
    { label: `${offer?.kind === "birthday" ? "Birthday offer" : "Loyalty offer"} (${offer?.percent}%)`, amountPence: offer?.amountPence ?? 0 },
    { label: pointsText(points?.used ?? 0), amountPence: points?.amountPence ?? 0 },
  ].filter((t) => t.amountPence > 0);

/** The same for a placed order. It doesn't say which reward it was: the page may be shared. */
export const takenOffOrder = ({ discount, rewardsPence }: Pick<CustomerOrder, "discount" | "rewardsPence">): Taken[] =>
  [
    { label: `Discount (${discount?.code ?? ""})`, amountPence: discount?.amountPence ?? 0 },
    { label: "Rewards", amountPence: rewardsPence },
  ].filter((t) => t.amountPence > 0);

/** What to tell a customer about their rewards, most useful first. */
export function rewardMessages({ balance, rewardPoints, rewardPence, offer, nthOrder, birthdayPercent }: RewardsView, hasBirthday: boolean): string[] {
  const messages: string[] = [];
  if (offer?.kind === "birthday") messages.push(`Happy birthday! Your next order gets ${offer.percent}% off.`);
  const steps = Math.floor(balance / rewardPoints);
  if (steps >= 1) messages.push(`You can use ${pointsText(steps * rewardPoints)} at checkout for ${formatPence(steps * rewardPence)} off.`);
  else if (balance < 0) messages.push("You’re below zero because points you had already used came from an order that was undone. New orders fill it up again.");
  else messages.push(`${pointsText(rewardPoints - balance)} to go for ${formatPence(rewardPence)} off.`);
  if (nthOrder) {
    const { every, percent, ordersToGo } = nthOrder;
    if (offer?.kind === "nth_order") messages.push(`Your next order gets ${percent}% off, like every ${ordinal(every)} one.`);
    else if (ordersToGo > 1) messages.push(`${ordersToGo - 1} more ${ordersToGo === 2 ? "order" : "orders"}, and the one after gets ${percent}% off.`);
  }
  if (birthdayPercent > 0 && !hasBirthday) messages.push(`Add your birthday below to get ${birthdayPercent}% off around it.`);
  return messages;
}

/** The form's text fields. */
export const LOYALTY_FIELDS = [
  "pointsPerPound", "rewardPoints", "rewardPounds", "birthdayPercent", "birthdayDaysAround", "nthOrder", "nthOrderPercent",
] as const;
export type LoyaltyForm = Record<(typeof LOYALTY_FIELDS)[number], string>;

export const toLoyaltyForm = (r: LoyaltyRules): LoyaltyForm => ({
  pointsPerPound: String(r.pointsPerPound),
  rewardPoints: String(r.rewardPoints),
  rewardPounds: penceToInput(r.rewardPence),
  birthdayPercent: String(r.birthdayPercent),
  birthdayDaysAround: String(r.birthdayDaysAround),
  nthOrder: String(r.nthOrder),
  nthOrderPercent: String(r.nthOrderPercent),
});

/** What can't be read becomes a number the API refuses, never 0: that would switch an offer off. */
const whole = (text: string) => (/^\d{1,6}$/.test(text) ? Number(text) : -1);
const percent = (text: string) => whole(text.replace(/\s*%$/, ""));
export const toLoyaltyRules = (f: LoyaltyForm, isActive: boolean): LoyaltyRules => ({
  isActive,
  pointsPerPound: whole(f.pointsPerPound),
  rewardPoints: whole(f.rewardPoints),
  rewardPence: parsePounds(f.rewardPounds) ?? -1,
  birthdayPercent: percent(f.birthdayPercent),
  birthdayDaysAround: whole(f.birthdayDaysAround),
  nthOrder: whole(f.nthOrder),
  nthOrderPercent: percent(f.nthOrderPercent),
});

/** The rules in one example, to spot a wrong number. */
export function loyaltyExample({ pointsPerPound, rewardPoints, rewardPence }: LoyaltyRules): string {
  const earned = pointsPerPound * 10;
  const back = (earned * rewardPence) / rewardPoints;
  return `Someone who spends £10.00 earns ${pointsText(earned)}, worth ${formatPence(Math.round(back))}. That gives back ${Math.round(back) / 10}% of what they spend.`;
}
