"use client";

import { useActionState } from "react";
import { saveProductAction } from "@/app/staff/menu-actions";
import { PhotoField, PictureField } from "@/components/staff/PictureField";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import { ALLERGENS, type Allergen } from "@/lib/allergens";
import type { Category, ModifierGroup, Product, TaxRate } from "@/lib/api";
import { DIETS, SPICE, type Diet, type Spice } from "@/lib/diets";
import { initialFormState } from "@/lib/forms";
import { formatPriceDelta, penceToInput } from "@/lib/money";

type Props = {
  brandId: string;
  product?: Product;
  categories: Category[];
  taxRates: TaxRate[];
  modifierGroups: ModifierGroup[];
};

/** New product (no `product`) or edit. The API validates everything again. */
export function ProductForm({ brandId, product, categories, taxRates, modifierGroups }: Props) {
  const [state, action, pending] = useActionState(saveProductAction.bind(null, brandId, product?.id ?? null), initialFormState);
  const v = state.values;
  const e = state.fieldErrors ?? {};
  const list = (csv: string | undefined, fallback: string[]) => (csv === undefined ? fallback : csv ? csv.split(",") : []);
  const allergens = list(v?.allergens, product?.allergens ?? []);
  const diets = list(v?.diets, product?.diets ?? []);
  const spice = list(v?.spice, product?.spice ?? []);
  const groupIds = list(v?.modifierGroupIds, product?.modifierGroupIds ?? []);
  const activeRates = taxRates.filter((r) => r.isActive || r.id === product?.taxRateId);

  return (
    <form key={state.attempt} action={action} noValidate className="flex max-w-2xl flex-col gap-6">
      <FormAlert state={state} />
      <input type="hidden" name="originalAllergens" value={[...(product?.allergens ?? [])].sort().join(",")} />

      <SelectField
        label="Category"
        name="categoryId"
        value={v?.categoryId ?? product?.categoryId}
        error={e.categoryId}
        options={categories.map((c) => ({ value: c.id, label: c.name }))}
      />
      <TextField label="Name" name="name" required maxLength={120} defaultValue={v?.name ?? product?.name} error={e.name} />
      <TextField
        label="Description"
        name="description"
        multiline
        maxLength={500}
        defaultValue={v?.description ?? product?.description}
        error={e.description}
      />
      <PictureField value={v?.picture ?? product?.picture} error={e.picture} hint="A drawing of this kind of food, shown beside the dish." />
      <PhotoField value={v?.photo ?? product?.photo} error={e.photo} hint="Only choose one that really looks like the dish. It is shown instead of the drawing." />
      <div className="grid gap-6 sm:grid-cols-2">
        <TextField
          label="Price (£)"
          name="price"
          inputMode="decimal"
          hint="Including VAT, e.g. 8.95"
          required
          defaultValue={v?.price ?? (product ? penceToInput(product.pricePence) : "")}
          error={e.price}
        />
        <SelectField
          label="VAT rate"
          name="taxRateId"
          value={v?.taxRateId ?? product?.taxRateId}
          error={e.taxRateId}
          options={activeRates.map((r) => ({ value: r.id, label: `${r.name} (${r.rateBps / 100}%)` }))}
        />
      </div>

      <fieldset className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4" aria-describedby="allergen-help">
        <legend className="px-1 text-lg font-semibold text-ink">Allergens</legend>
        <p id="allergen-help" className="text-sm text-ink-muted">
          Tick every allergen in the dish, from the recipe and supplier information. Leaving all unticked means the dish
          contains none of the 14. Never guess.
        </p>
        <div className="grid gap-x-6 sm:grid-cols-2">
          {(Object.keys(ALLERGENS) as Allergen[]).map((key) => (
            <Checkbox key={key} name="allergens" value={key} label={ALLERGENS[key]} defaultChecked={allergens.includes(key)} />
          ))}
        </div>
        <div className="mt-2 border-t border-border pt-3">
          {e.allergensConfirmed && (
            <p id="confirm-error" className="mb-1 text-sm font-semibold text-danger-700">
              <span aria-hidden="true">! </span>
              {e.allergensConfirmed}
            </p>
          )}
          <Checkbox
            name="allergensConfirmed"
            label="I have checked these allergens against the recipe"
            description={product ? "Needed only when you change the allergens." : "Needed for every new product."}
            defaultChecked={v?.allergensConfirmed === "on"}
            aria-invalid={e.allergensConfirmed ? true : undefined}
            aria-errormessage={e.allergensConfirmed ? "confirm-error" : undefined}
          />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-1" aria-describedby={e.diets ? "diets-error diets-help" : "diets-help"}>
        <legend className="mb-1 font-semibold text-ink">Suitable for</legend>
        <p id="diets-help" className="text-sm text-ink-muted">
          Customers can filter by this. Tick only what the recipe and the supplier prove, as the dish is served. Halal needs the supplier’s certificate.
        </p>
        {e.diets && (
          <p id="diets-error" className="text-sm font-semibold text-danger-700">
            <span aria-hidden="true">! </span>
            {e.diets}
          </p>
        )}
        <div className="grid gap-x-6 sm:grid-cols-3">
          {(Object.keys(DIETS) as Diet[]).map((d) => (
            <Checkbox key={d} name="diets" value={d} label={DIETS[d]} defaultChecked={diets.includes(d)} />
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-1" aria-describedby="spice-help">
        <legend className="mb-1 font-semibold text-ink">How spicy</legend>
        <p id="spice-help" className="text-sm text-ink-muted">
          Tick every level it can be ordered at. Leave all unticked if you’re not sure.
        </p>
        <div className="grid gap-x-6 sm:grid-cols-4">
          {(Object.keys(SPICE) as Spice[]).map((s) => (
            <Checkbox key={s} name="spice" value={s} label={SPICE[s]} defaultChecked={spice.includes(s)} />
          ))}
        </div>
      </fieldset>

      {modifierGroups.length > 0 && (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-2 font-semibold text-ink">Option groups</legend>
          {modifierGroups.map((g) => (
            <Checkbox
              key={g.id}
              name="modifierGroupIds"
              value={g.id}
              label={g.name}
              description={g.modifiers.map((m) => `${m.name} ${formatPriceDelta(m.priceDeltaPence)}`.trim()).join(", ") || "No options yet"}
              defaultChecked={groupIds.includes(g.id)}
            />
          ))}
        </fieldset>
      )}

      <Checkbox
        name="isAvailable"
        label="Available to order"
        description="Untick when sold out; customers can’t add it."
        defaultChecked={v ? v.isAvailable === "on" : (product?.isAvailable ?? true)}
      />
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          {product ? "Save changes" : "Create product"}
        </Button>
      </div>
    </form>
  );
}

function SelectField({
  label,
  name,
  value,
  error,
  options,
}: {
  label: string;
  name: string;
  value?: string;
  error?: string;
  options: { value: string; label: string }[];
}) {
  const errorId = `${name}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="font-semibold text-ink">
        {label}
      </label>
      {error && (
        <p id={errorId} className="text-sm font-semibold text-danger-700">
          {error}
        </p>
      )}
      <select
        id={name}
        name={name}
        defaultValue={value ?? options[0]?.value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="min-h-11 rounded-md border border-border-strong bg-surface px-3 text-base text-ink"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
