import { dietText, type Diet, type Spice } from "@/lib/diets";

/** "Vegan · Halal": only what an admin has confirmed. Nothing confirmed shows nothing. */
export function DietLine({ diets, spice }: { diets: readonly Diet[]; spice: readonly Spice[] }) {
  const text = dietText(diets, spice);
  return text ? <span className="block text-sm font-semibold text-success-700">{text}</span> : null;
}
