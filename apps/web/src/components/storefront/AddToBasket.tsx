"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AllergenList } from "@/components/ui/AllergenList";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { Button } from "@/components/ui/Button";
import { DishImage } from "@/components/ui/FoodPhoto";
import { cx } from "@/components/ui/cx";
import { ChoiceRow } from "@/components/ui/ChoiceRow";
import { Icon } from "@/components/ui/Icon";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { TextField } from "@/components/ui/TextField";
import { allergenLabel } from "@/lib/allergens";
import { addItem, itemCount, itemKey, linesOf, MAX_NOTE, MAX_QUANTITY, setQuantity, tidyNote, type BasketItem } from "@/lib/basket";
import { useBasket } from "@/lib/basket-store";
import { formatPence, formatPriceDelta } from "@/lib/money";
import { canBeOrdered, chosenOptions, defaultSelections, selectionErrors, selectionsFrom, unitPricePence, type Selections } from "@/lib/options";
import type { StorefrontBrand, StorefrontProduct } from "@/lib/storefront-types";
import { isPhoto } from "@/lib/photos";
import { choiceRule } from "@/lib/storefront-text";
import type { Suggestion } from "@/lib/suggestions";
import { RemoveDialog } from "./RemoveDialog";
import { SuggestionList } from "./SuggestionList";

type Props = { locationSlug: string; brand: StorefrontBrand; product: StorefrontProduct; /** Offered in the options dialog. */ suggestions?: Suggestion[] };

/** So many at a time, of those not in the basket yet. */
const SUGGESTIONS_SHOWN = 4;

/**
 * "Add" on a dish: straight in when there's nothing to choose, otherwise the options dialog.
 * Once it is in the basket the button becomes − 1 +, so the menu itself shows what was chosen.
 */
export function AddToBasket({ locationSlug, brand, product, suggestions = [] }: Props) {
  const [items, updateBasket] = useBasket(locationSlug);
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [notice, setNotice] = useState("");
  const addRef = useRef<HTMLButtonElement>(null);
  const increaseRef = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);

  const lines = linesOf(items, product.id);
  const count = itemCount(lines);
  const inBasket = count > 0;
  const hasOptions = product.optionGroups.length > 0;

  // "Add" and − 1 + take each other's place: the keyboard focus goes along, but only after a press here.
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (inBasket ? increaseRef : addRef).current?.focus({ preventScroll: true });
  }, [inBasket]);

  if (!canBeOrdered(product)) return <span className="text-ink-muted">Not available</span>;

  const ofBrand = { brandSlug: brand.slug, brandName: brand.name, brandColor: brand.primaryColor };
  const base = { ...ofBrand, productId: product.id, name: product.name, photo: product.photo, picture: product.picture };

  function add(item: BasketItem, extras: BasketItem[] = []) {
    const added: BasketItem[] = [];
    moveFocus.current = !inBasket;
    updateBasket((all) =>
      [item, ...extras].reduce((soFar, next) => {
        const result = addItem(soFar, next);
        if (result.added) added.push(next);
        return result.items;
      }, all),
    );
    if (!added.includes(item)) moveFocus.current = false;
    const names = added.map((i) => `${i.quantity} × ${i.name}`).join(", ");
    const full = added.length <= extras.length ? "Your basket is full. Remove something first." : "";
    setNotice([names && `Added ${names} to your basket.`, full].filter(Boolean).join(" "));
  }

  function addOne() {
    if (hasOptions) setOpen(true);
    else add({ ...base, optionIds: [], optionNames: [], quantity: 1, estimatePence: product.pricePence });
  }

  function takeOne(line: BasketItem) {
    moveFocus.current = count === 1;
    updateBasket((all) => setQuantity(all, itemKey(line), line.quantity - 1));
    setNotice(count === 1 ? `Removed ${product.name} from your basket.` : `Took 1 × ${product.name} out of your basket.`);
  }

  const plain = lines.find((l) => l.optionIds.length === 0 && !l.note);
  const isFull = !hasOptions && (plain?.quantity ?? 0) >= MAX_QUANTITY;
  const last = lines.at(-1);

  return (
    <>
      {inBasket ? (
        <QuantityStepper
          value={count}
          label={product.name}
          min={0}
          max={isFull ? count : Infinity}
          increaseRef={increaseRef}
          // The last one, or a choice between different ones, is never taken out without asking.
          onChange={(next) => (next > count ? addOne() : lines.length === 1 && count > 1 ? takeOne(lines[0]) : setRemoving(true))}
        />
      ) : (
        <Button
          ref={addRef}
          aria-label={`Add ${product.name}`}
          className="scroll-my-24" // never focused under the bars that stay on screen
          onClick={addOne}
        >
          Add
        </Button>
      )}
      <span role="status" className="sr-only">
        {notice}
      </span>
      {removing && inBasket && (
        <RemoveDialog
          name={product.name}
          lines={lines}
          onClose={() => setRemoving(false)}
          onRemove={(line) => {
            setRemoving(false);
            takeOne(line);
          }}
        />
      )}
      {open && (
        <OptionsDialog
          brand={brand}
          product={product}
          again={last}
          suggestions={suggestions.filter((s) => linesOf(items, s.id).length === 0).slice(0, SUGGESTIONS_SHOWN)}
          onClose={() => setOpen(false)}
          onAdd={(selections, quantity, note, extras) => {
            const chosen = chosenOptions(product.optionGroups, selections);
            add(
              {
                ...base,
                optionIds: chosen.map((o) => o.id),
                optionNames: chosen.map((o) => o.name),
                quantity,
                note: tidyNote(note),
                estimatePence: unitPricePence(product, selections),
              },
              extras.map(({ id, name, pricePence, photo, picture }) => ({
                ...ofBrand, productId: id, name, photo, picture, optionIds: [], optionNames: [], quantity: 1, estimatePence: pricePence,
              })),
            );
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

/** Also used by the till, with its own hint for the note and no drawing: staff need the room. */
export function OptionsDialog({
  showPicture = true,
  noteHint = "For example: no onions, less spicy. Extras that cost money can’t be added here. Tell us about allergies at the checkout.",
  brand,
  product,
  again,
  suggestions = [],
  onClose,
  onAdd,
}: {
  showPicture?: boolean;
  noteHint?: string;
  brand: StorefrontBrand;
  product: StorefrontProduct;
  /** What they chose before, to start from: "one more" is usually the same again. */
  again?: Pick<BasketItem, "optionIds" | "note">;
  suggestions?: Suggestion[];
  onClose: () => void;
  onAdd: (selections: Selections, quantity: number, note: string, extras: Suggestion[]) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [selections, setSelections] = useState<Selections>(() => (again ? selectionsFrom(product.optionGroups, again.optionIds) : defaultSelections(product.optionGroups)));
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState(again?.note ?? "");
  const [extraIds, setExtraIds] = useState<string[]>([]);
  const [showErrors, setShowErrors] = useState(false);
  const errors = selectionErrors(product.optionGroups, selections);
  const unit = unitPricePence(product, selections);
  const extras = suggestions.filter((s) => extraIds.includes(s.id));
  const total = unit * quantity + extras.reduce((sum, s) => sum + s.pricePence, 0);

  // Native modal: traps focus, closes on Escape, returns focus to the "Add" button.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function toggle(groupId: string, optionId: string, single: boolean, max: number) {
    setSelections((s) => {
      const current = s[groupId] ?? [];
      if (single || (max === 1 && !current.includes(optionId))) return { ...s, [groupId]: [optionId] };
      return { ...s, [groupId]: current.includes(optionId) ? current.filter((x) => x !== optionId) : [...current, optionId] };
    });
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      // A sheet from the bottom on phones, a centred box on larger screens.
      className="mx-auto mt-auto mb-0 max-h-[calc(100dvh-2rem)] w-full max-w-lg scroll-pb-28 rounded-t-lg bg-surface p-0 text-ink shadow-raised backdrop:bg-black/60 sm:my-auto sm:rounded-lg"
    >
      <BrandTheme color={brand.primaryColor}>
        <form
          className="flex flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            if (Object.keys(errors).length > 0) setShowErrors(true);
            else onAdd(selections, quantity, note, extras);
          }}
        >
          {showPicture && (
            <DishImage photo={product.photo} picture={product.picture} sizes="32rem" className={cx("rounded-none", isPhoto(product.photo) ? "h-52 sm:h-60" : "h-24 sm:h-28")} />
          )}
          <div className="flex items-start justify-between gap-4 border-b border-border p-6 pb-4">
            <div className="flex min-w-0 flex-col gap-1 pr-10">
              <p className="text-sm font-semibold text-ink-muted">{brand.name}</p>
              <h2 id={`${id}-title`} className="text-2xl font-bold text-ink">
                {product.name}
              </h2>
              {product.description && <p className="text-pretty text-ink-muted">{product.description}</p>}
              <AllergenList allergens={product.allergens} />
            </div>
            <button
              type="button"
              onClick={() => ref.current?.close()}
              aria-label="Close"
              className="absolute top-3 right-3 inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border-strong bg-surface text-ink hover:bg-canvas"
            >
              <Icon name="close" />
            </button>
          </div>

          <div className="flex flex-col gap-6 p-6">
          {product.optionGroups.map((g) => {
            const single = g.maxSelect === 1 && g.minSelect === 1;
            const error = showErrors ? errors[g.id] : undefined;
            return (
              <fieldset key={g.id} aria-describedby={error ? `${id}-${g.id}-error` : undefined} className="flex flex-col gap-2">
                <legend className="mb-2 font-heading text-lg font-semibold text-ink">
                  {g.name} ({choiceRule(g.minSelect, g.maxSelect)})
                </legend>
                {g.options.map((o) => (
                  <ChoiceRow
                    key={o.id}
                    type={single ? "radio" : "checkbox"}
                    name={`${id}-${g.id}`}
                    label={o.name}
                    detail={formatPriceDelta(o.priceDeltaPence)}
                    note={o.allergens.length > 0 ? `Contains ${o.allergens.map(allergenLabel).join(", ")}` : undefined}
                    invalid={!!error}
                    checked={(selections[g.id] ?? []).includes(o.id)}
                    onChange={() => toggle(g.id, o.id, single, g.maxSelect)}
                  />
                ))}
                {error && (
                  <p
                    id={`${id}-${g.id}-error`}
                    role="alert"
                    className="flex items-center gap-1.5 rounded-md bg-danger-50 px-4 py-2 text-sm font-semibold text-danger-700"
                  >
                    <Icon name="alert" className="size-4" />
                    {error}
                  </p>
                )}
              </fieldset>
            );
          })}
            <SuggestionList
              suggestions={suggestions}
              chosen={extraIds}
              onToggle={(extra) => setExtraIds((all) => (all.includes(extra) ? all.filter((x) => x !== extra) : [...all, extra]))}
            />
            <TextField
              label="Note for the kitchen (optional)"
              name="note"
              hint={noteHint}
              maxLength={MAX_NOTE}
              autoComplete="off"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>

          <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-border bg-surface px-6 py-4">
            <QuantityStepper value={quantity} onChange={setQuantity} label={product.name} />
            <Button type="submit" size="lg" className="flex-1 whitespace-nowrap">
              Add {quantity + extras.length} · {formatPence(total)}
            </Button>
          </div>
        </form>
      </BrandTheme>
    </dialog>
  );
}
