import { allergenLabel } from "@/lib/allergens";

/**
 * Allergens declared for a product. Never empty-by-accident: an explicit "None declared" message
 * is shown, and staff remain responsible for the data (blueprint §11, §26).
 */
export function AllergenList({ allergens }: { allergens: readonly string[] }) {
  if (allergens.length === 0) {
    return <p className="text-sm text-ink-muted">No allergens declared.</p>;
  }
  return (
    <p className="text-sm text-ink">
      <span className="font-semibold">Contains: </span>
      {allergens.map(allergenLabel).join(", ")}
    </p>
  );
}
