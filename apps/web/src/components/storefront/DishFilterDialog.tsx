"use client";

import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ChoiceRow } from "@/components/ui/ChoiceRow";
import { useModal } from "@/components/ui/use-modal";
import { allergenLabel } from "@/lib/allergens";
import { DIETS, SPICE } from "@/lib/diets";
import { SORTS, type DishFilters, type Sort, type usefulFilters } from "@/lib/dish-search";
import { formatPence } from "@/lib/money";

type Props = {
  filters: DishFilters;
  useful: ReturnType<typeof usefulFilters>;
  /** Dishes found with these. */
  count: number;
  onChange: (part: Partial<DishFilters>) => void;
  onClear: () => void;
  onClose: () => void;
};
const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/** All filters. Each tap counts at once, and the button says how many dishes are left. */
export function DishFilterDialog({ filters, useful, count, onChange, onClear, onClose }: Props) {
  const ref = useModal();
  const id = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onClose={(e) => !e.currentTarget.open && onClose()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100%-2rem))] flex-col overflow-hidden rounded-lg bg-surface text-ink shadow-raised backdrop:bg-black/60 open:flex"
    >
      <h2 id={`${id}-title`} className="px-5 pt-5 pb-3 text-2xl font-bold">
        Filters
      </h2>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 pb-5">
        {useful.diets.length > 0 && (
          <Group title="Food" note="Only dishes the kitchen has confirmed.">
            {useful.diets.map((d) => (
              <ChoiceRow key={d} type="checkbox" label={DIETS[d]} checked={filters.diets.includes(d)} onChange={() => onChange({ diets: toggle(filters.diets, d) })} />
            ))}
          </Group>
        )}
        {useful.prices.length > 0 && (
          <Group title="Price">
            {[null, ...useful.prices].map((p) => (
              <ChoiceRow key={p} type="radio" name={`${id}-price`} label={p === null ? "Any price" : `Under ${formatPence(p).replace(".00", "")}`} checked={filters.maxPence === p} onChange={() => onChange({ maxPence: p })} />
            ))}
          </Group>
        )}
        {useful.spice.length > 0 && (
          <Group title="How spicy">
            {useful.spice.map((s) => (
              <ChoiceRow key={s} type="checkbox" label={SPICE[s]} checked={filters.spice.includes(s)} onChange={() => onChange({ spice: toggle(filters.spice, s) })} />
            ))}
          </Group>
        )}
        <Group title="Order">
          {(Object.keys(SORTS) as Sort[]).map((s) => (
            <ChoiceRow key={s} type="radio" name={`${id}-sort`} label={SORTS[s]} checked={filters.sort === s} onChange={() => onChange({ sort: s })} />
          ))}
        </Group>
        {useful.allergens.length > 0 && (
          <details open={filters.without.length > 0}>
            <summary className="flex min-h-11 cursor-pointer items-center text-lg font-bold">Leave out allergens{filters.without.length > 0 && ` (${filters.without.length})`}</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {useful.allergens.map((a) => (
                <ChoiceRow key={a} type="checkbox" label={`No ${allergenLabel(a).toLowerCase()}`} checked={filters.without.includes(a)} onChange={() => onChange({ without: toggle(filters.without, a) })} />
              ))}
            </div>
          </details>
        )}
      </div>
      <div className="flex gap-3 border-t border-border p-4">
        <Button variant="secondary" onClick={onClear}>
          Clear
        </Button>
        <Button className="flex-1" onClick={() => ref.current?.close()}>
          {count === 0 ? "No dishes found" : `Show ${count} ${count === 1 ? "dish" : "dishes"}`}
        </Button>
      </div>
    </dialog>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="text-lg font-bold">{title}</legend>
      {note && <p className="text-sm text-ink-muted">{note}</p>}
      <div className="mt-2 grid gap-2 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}
