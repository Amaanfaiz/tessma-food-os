"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AllergenList } from "@/components/ui/AllergenList";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { Button } from "@/components/ui/Button";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { addItem, type BasketItem } from "@/lib/basket";
import { useBasket } from "@/lib/basket-store";
import { formatPence, formatPriceDelta } from "@/lib/money";
import { canBeOrdered, chosenOptions, defaultSelections, selectionErrors, unitPricePence, type Selections } from "@/lib/options";
import type { StorefrontBrand, StorefrontProduct } from "@/lib/storefront-types";
import { choiceRule } from "@/lib/storefront-text";

type Props = { locationSlug: string; brand: StorefrontBrand; product: StorefrontProduct };

/** "Add" on a dish: straight in when there's nothing to choose, otherwise the options dialog. */
export function AddToBasket({ locationSlug, brand, product }: Props) {
  const [, updateBasket] = useBasket(locationSlug);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");

  if (!canBeOrdered(product)) return <span className="text-ink-muted">Not available</span>;

  function add(item: BasketItem) {
    let added = false;
    updateBasket((items) => {
      const result = addItem(items, item);
      added = result.added;
      return result.items;
    });
    setNotice(added ? `Added ${item.quantity} × ${item.name} to your basket.` : "Your basket is full. Remove something first.");
  }

  const base = {
    productId: product.id,
    name: product.name,
    brandSlug: brand.slug,
    brandName: brand.name,
    brandColor: brand.primaryColor,
  };

  return (
    <>
      <Button
        variant="accent"
        aria-label={`Add ${product.name}`}
        onClick={() =>
          product.optionGroups.length === 0
            ? add({ ...base, optionIds: [], optionNames: [], quantity: 1, estimatePence: product.pricePence })
            : setOpen(true)
        }
      >
        Add
      </Button>
      <span role="status" className="sr-only">
        {notice}
      </span>
      {open && (
        <OptionsDialog
          brand={brand}
          product={product}
          onClose={() => setOpen(false)}
          onAdd={(selections, quantity) => {
            const chosen = chosenOptions(product.optionGroups, selections);
            add({
              ...base,
              optionIds: chosen.map((o) => o.id),
              optionNames: chosen.map((o) => o.name),
              quantity,
              estimatePence: unitPricePence(product, selections),
            });
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function OptionsDialog({
  brand,
  product,
  onClose,
  onAdd,
}: {
  brand: StorefrontBrand;
  product: StorefrontProduct;
  onClose: () => void;
  onAdd: (selections: Selections, quantity: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [selections, setSelections] = useState<Selections>(() => defaultSelections(product.optionGroups));
  const [quantity, setQuantity] = useState(1);
  const [showErrors, setShowErrors] = useState(false);
  const errors = selectionErrors(product.optionGroups, selections);
  const unit = unitPricePence(product, selections);

  // Native modal: traps focus, closes on Escape, returns focus to the "Add" button.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function toggle(groupId: string, optionId: string, single: boolean) {
    setSelections((s) => {
      const current = s[groupId] ?? [];
      if (single) return { ...s, [groupId]: [optionId] };
      return { ...s, [groupId]: current.includes(optionId) ? current.filter((x) => x !== optionId) : [...current, optionId] };
    });
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100%-2rem))] rounded-lg p-0 shadow-raised backdrop:bg-ink/50"
    >
      <BrandTheme color={brand.primaryColor}>
        <form
          className="flex flex-col gap-5 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (Object.keys(errors).length > 0) setShowErrors(true);
            else onAdd(selections, quantity);
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-ink-muted">{brand.name}</p>
              <h2 id={`${id}-title`} className="text-2xl font-bold text-ink">
                {product.name}
              </h2>
            </div>
            <Button variant="ghost" onClick={() => ref.current?.close()} aria-label="Close">
              ✕
            </Button>
          </div>
          {product.description && <p className="text-ink-muted">{product.description}</p>}
          <AllergenList allergens={product.allergens} />

          {product.optionGroups.map((g) => {
            const single = g.maxSelect === 1 && g.minSelect === 1;
            const error = showErrors ? errors[g.id] : undefined;
            return (
              <fieldset key={g.id} aria-describedby={error ? `${id}-${g.id}-error` : undefined} className="flex flex-col gap-2">
                <legend className="mb-2 font-semibold text-ink">
                  {g.name} <span className="font-normal text-ink-muted">({choiceRule(g.minSelect, g.maxSelect)})</span>
                </legend>
                {g.options.map((o) => (
                  <label
                    key={o.id}
                    className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md border border-border px-3 has-checked:border-accent"
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type={single ? "radio" : "checkbox"}
                        name={`${id}-${g.id}`}
                        checked={(selections[g.id] ?? []).includes(o.id)}
                        onChange={() => toggle(g.id, o.id, single)}
                        className="size-5 accent-[var(--accent)]"
                      />
                      {o.name}
                    </span>
                    <span className="text-ink-muted">{formatPriceDelta(o.priceDeltaPence)}</span>
                  </label>
                ))}
                {error && (
                  <p id={`${id}-${g.id}-error`} className="text-sm font-medium text-danger-700">
                    {error}
                  </p>
                )}
              </fieldset>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <QuantityStepper value={quantity} onChange={setQuantity} label={product.name} />
            <Button type="submit" variant="accent" size="lg">
              Add {quantity} · {formatPence(unit * quantity)}
            </Button>
          </div>
        </form>
      </BrandTheme>
    </dialog>
  );
}
