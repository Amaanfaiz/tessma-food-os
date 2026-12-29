/** What to pack with an order, for the kitchen. "" when they asked for nothing. */
export function packingText({ cutlerySets, napkins }: { cutlerySets: number; napkins: boolean }): string {
  const cutlery = cutlerySets > 0 ? `${cutlerySets} cutlery ${cutlerySets === 1 ? "set" : "sets"}` : "";
  return [cutlery, napkins ? "napkins" : ""].filter(Boolean).join(" and ");
}
