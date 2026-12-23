/** When a delivery should arrive, for an order or null if it is collected. */
export const arrival = ({ deliverFrom, deliverUntil }: { deliverFrom: Date | null; deliverUntil: Date | null }): { from: string; until: string } | null =>
  deliverFrom && deliverUntil && { from: deliverFrom.toISOString(), until: deliverUntil.toISOString() };

/** For a kitchen that has the food ready at `readyAt`. */
export function arrivalAfter(readyAt: Date, { travelMinutes, windowMinutes }: { travelMinutes: number; windowMinutes: number }) {
  const deliverFrom = new Date(readyAt.getTime() + travelMinutes * 60_000);
  return { deliverFrom, deliverUntil: new Date(deliverFrom.getTime() + windowMinutes * 60_000) };
}
