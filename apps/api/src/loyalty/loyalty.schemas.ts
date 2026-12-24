import { z } from 'zod';
import type { OfferKind } from '../generated/prisma/enums.js';

const whole = (min: number, max: number) => z.int(`Enter ${min} to ${max}.`).min(min, `Enter ${min} to ${max}.`).max(max, `Enter ${min} to ${max}.`);
const AMOUNT = 'Enter an amount from 0.01 to 100.00.';
/** The most of their spending customers can get back as points. */
export const MAX_BACK_PERCENT = 50;

export const loyaltySchema = z
  .strictObject({
    isActive: z.boolean(),
    pointsPerPound: whole(1, 1000),
    /** So many points... */
    rewardPoints: whole(1, 100_000),
    /** ...are worth so much. */
    rewardPence: z.int(AMOUNT).min(1, AMOUNT).max(10_000, AMOUNT),
    /** 0 = no birthday offer. */
    birthdayPercent: whole(0, 50),
    /** Also this many days before and after. */
    birthdayDaysAround: whole(0, 7),
    nthOrder: whole(2, 100),
    /** 0 = no offer on every nth order. */
    nthOrderPercent: whole(0, 50),
  })
  .superRefine((r, ctx) => {
    // Pence back per pound spent is the percentage. Catches a slip like 1 point = 50p.
    if ((r.pointsPerPound * r.rewardPence) / r.rewardPoints > MAX_BACK_PERCENT) {
      ctx.addIssue({ code: 'custom', path: ['rewardPence'], message: 'This gives back more than half of what people spend.' });
    }
  });
export type LoyaltyRules = z.infer<typeof loyaltySchema>;

/** What the form starts with. Nothing happens until an admin switches it on. */
export const SUGGESTED: LoyaltyRules = {
  isActive: false,
  pointsPerPound: 10,
  rewardPoints: 100,
  rewardPence: 50,
  birthdayPercent: 10,
  birthdayDaysAround: 1,
  nthOrder: 5,
  nthOrderPercent: 5,
};

/** What joining brings, for anyone to read. null = no such offer. */
export interface Perks {
  pointsPerPound: number;
  birthdayPercent: number | null;
  nthOrder: { every: number; percent: number } | null;
}

/** What a customer sees of their own rewards. */
export interface RewardsView {
  pointsPerPound: number;
  rewardPoints: number;
  rewardPence: number;
  /** Below zero when points were used that came from an order undone later. */
  balance: number;
  /** On their next order, if they order today. */
  offer: { kind: OfferKind; percent: number } | null;
  /** ordersToGo 1 = the next one. */
  nthOrder: { every: number; percent: number; ordersToGo: number } | null;
  birthdayPercent: number;
}
