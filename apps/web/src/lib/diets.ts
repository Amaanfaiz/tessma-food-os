/** What an admin can confirm about a dish (ADR 0042). Keys match the API. Nothing confirmed is never shown as "no". */
export const DIETS = { vegetarian: "Vegetarian", vegan: "Vegan", halal: "Halal" } as const;
export type Diet = keyof typeof DIETS;

/** From the mildest to the hottest. */
export const SPICE = { not_spicy: "Not spicy", mild: "Mild", medium: "Medium", hot: "Hot" } as const;
export type Spice = keyof typeof SPICE;

/** "Vegan · Halal · Hot". Vegan says vegetarian too; heat is named only if every version of the dish has it. */
export function dietText(diets: readonly Diet[], spice: readonly Spice[]): string {
  const shown = (Object.keys(DIETS) as Diet[]).filter((d) => diets.includes(d) && !(d === "vegetarian" && diets.includes("vegan")));
  const heat = spice.length > 0 && spice.every((s) => s === "medium" || s === "hot") ? [spice.includes("medium") ? "Medium spicy" : "Hot"] : [];
  return [...shown.map((d) => DIETS[d]), ...heat].join(" · ");
}
