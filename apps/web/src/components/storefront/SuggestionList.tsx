import { DishImage } from "@/components/ui/FoodPhoto";
import { allergenLabel } from "@/lib/allergens";
import { formatPriceDelta } from "@/lib/money";
import type { Suggestion } from "@/lib/suggestions";

/** "Goes well with": sides and drinks to tick, added together with the dish. Nothing is ever ticked beforehand. */
export function SuggestionList({ suggestions, chosen, onToggle }: { suggestions: Suggestion[]; chosen: string[]; onToggle: (id: string) => void }) {
  if (suggestions.length === 0) return null;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-heading text-lg font-semibold text-ink">Goes well with (optional)</legend>
      {suggestions.map((s) => (
        <label
          key={s.id}
          className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border border-border-strong bg-surface p-2 pr-4 text-ink has-checked:border-primary-600 has-checked:bg-primary-50 has-checked:ring-1 has-checked:ring-primary-600"
        >
          <DishImage photo={s.photo} picture={s.picture} sizes="4rem" className="size-16" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-semibold">{s.name}</span>
            <span className="text-sm">{s.allergens.length === 0 ? "No allergens declared" : `Contains ${s.allergens.map(allergenLabel).join(", ")}`}</span>
            <span className="tabular-nums">{formatPriceDelta(s.pricePence)}</span>
          </span>
          <input type="checkbox" className="size-6 shrink-0 accent-primary-600" checked={chosen.includes(s.id)} onChange={() => onToggle(s.id)} />
        </label>
      ))}
    </fieldset>
  );
}
