"use client";

import { useState } from "react";
import { DishNote } from "@/components/storefront/DishNote";
import { OptionsDialog } from "@/components/storefront/AddToBasket";
import { Button } from "@/components/ui/Button";
import { ChoiceRow } from "@/components/ui/ChoiceRow";
import { cx } from "@/components/ui/cx";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { EmptyState } from "@/components/ui/states";
import { TextField } from "@/components/ui/TextField";
import { addItem, itemCount, itemKey, mentionsAllergy, setNote, setQuantity, tidyNote, type BasketItem } from "@/lib/basket";
import { formatPence, penceToInput } from "@/lib/money";
import { canBeOrdered, chosenOptions, unitPricePence, type Selections } from "@/lib/options";
import type { StorefrontBrand, StorefrontMenu, StorefrontProduct } from "@/lib/storefront-types";
import { likelyCash, priceNow, type CashGiven } from "@/lib/till";

/** What staff use to put an order together: at the till (ADR 0022) and at a table (ADR 0028). */

const NOTE_HINT = "For example: no onions, less spicy. An allergy has its own box in the order.";

/** The order being typed in, at today's prices. `knownAllergy`: said earlier by the same guests. */
export function useOrderPad(menus: StorefrontMenu[], knownAllergy: string | null = null) {
  const [items, setItems] = useState<BasketItem[]>([]);
  const [notice, setNotice] = useState("");
  /** null = not touched. A dish's note about an allergy opens the box. */
  const [allergyTicked, setAllergyTicked] = useState<boolean | null>(null);
  const lines = items.map((item) => ({ item, key: itemKey(item), unitPence: priceNow(menus, item) }));

  function add(brand: StorefrontBrand, product: StorefrontProduct, selections: Selections, quantity: number, note: string) {
    const chosen = chosenOptions(product.optionGroups, selections);
    const result = addItem(items, {
      productId: product.id,
      name: product.name,
      brandSlug: brand.slug,
      brandName: brand.name,
      brandColor: brand.primaryColor,
      optionIds: chosen.map((o) => o.id),
      optionNames: chosen.map((o) => o.name),
      quantity,
      note: tidyNote(note),
      estimatePence: unitPricePence(product, selections),
    });
    setItems(result.items);
    setNotice(result.added ? `Added ${quantity} × ${product.name}.` : "The order is full.");
  }

  return {
    lines,
    notice,
    count: itemCount(items),
    /** Something can't be ordered any more. */
    gone: lines.some((l) => l.unitPence === null),
    total: lines.reduce((n, l) => n + (l.unitPence ?? 0) * l.item.quantity, 0),
    hasAllergy: allergyTicked ?? (knownAllergy !== null || items.some((i) => mentionsAllergy(i.note))),
    knownAllergy,
    setAllergyTicked,
    add,
    setNote: (key: string, note: string) => setItems((all) => setNote(all, key, note)),
    setQuantity: (key: string, quantity: number) => setItems((all) => setQuantity(all, key, quantity)),
    /** As the API wants them. */
    toSend: () => items.map(({ productId, optionIds, quantity, note }) => ({ productId, optionIds, quantity, note })),
  };
}
export type OrderPad = ReturnType<typeof useOrderPad>;

/** Every brand's dishes. One tap adds a dish; one with choices asks first. */
export function DishMenu({ menus, busy, notice, onAdd }: { menus: StorefrontMenu[]; busy: boolean; notice: string; onAdd: OrderPad["add"] }) {
  const [brandSlug, setBrandSlug] = useState(menus[0].brand.slug);
  const [choosing, setChoosing] = useState<{ brand: StorefrontBrand; product: StorefrontProduct } | null>(null);
  const menu = menus.find((m) => m.brand.slug === brandSlug) ?? menus[0];
  return (
    <>
      <section aria-label="Menu" className="flex min-w-0 flex-col gap-5">
        <div role="group" aria-label="Brands" className="flex flex-wrap gap-2">
          {menus.map(({ brand }) => (
            <button
              key={brand.slug}
              type="button"
              aria-pressed={brand === menu.brand}
              onClick={() => setBrandSlug(brand.slug)}
              className={cx(
                "min-h-12 rounded-md border px-4 text-lg font-semibold",
                brand === menu.brand ? "border-primary-600 bg-primary-600 text-on-primary" : "border-border-strong bg-surface text-ink hover:bg-canvas",
              )}
            >
              {brand.name}
            </button>
          ))}
        </div>
        {menu.categories.length === 0 && <EmptyState title="No dishes yet" />}
        {menu.categories.map((c) => (
          <section key={c.id} aria-label={c.name} className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold text-ink">{c.name}</h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {c.products.map((p) => {
                const soldOut = !canBeOrdered(p);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      disabled={soldOut || busy}
                      onClick={() => (p.optionGroups.length === 0 ? onAdd(menu.brand, p, {}, 1, "") : setChoosing({ brand: menu.brand, product: p }))}
                      className="flex h-full min-h-20 w-full flex-col justify-between gap-1 rounded-md border border-border-strong bg-surface p-3 text-left text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:bg-canvas disabled:text-ink-muted"
                    >
                      <span className="font-semibold">{p.name}</span>
                      <span>{soldOut ? "Sold out" : formatPence(p.pricePence)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <p role="status" className="sr-only">
          {notice}
        </p>
      </section>
      {choosing && (
        <OptionsDialog
          brand={choosing.brand}
          product={choosing.product}
          noteHint={NOTE_HINT}
          showPicture={false}
          onClose={() => setChoosing(null)}
          onAdd={(selections, quantity, note) => {
            onAdd(choosing.brand, choosing.product, selections, quantity, note);
            setChoosing(null);
          }}
        />
      )}
    </>
  );
}

export function OrderLines({ pad }: { pad: OrderPad }) {
  const { lines } = pad;
  return lines.length === 0 ? (
    <p className="text-ink-muted">Tap a dish to start.</p>
  ) : (
    <ul className="flex flex-col">
      {lines.map(({ item, key: k, unitPence }) => (
        <li key={k} className="flex flex-col gap-1 border-b border-border py-3 first:pt-0">
          <div className="flex justify-between gap-3 text-ink">
            <p className="min-w-0 font-semibold">
              {item.name}
              {item.optionNames.length > 0 && <span className="block text-sm font-normal">{item.optionNames.join(", ")}</span>}
              <span className="block text-sm font-normal text-ink-muted">{item.brandName}</span>
            </p>
            <span className="tabular-nums">{unitPence === null ? "–" : formatPence(unitPence * item.quantity)}</span>
          </div>
          {unitPence === null && <p className="font-semibold text-danger-700">Not available any more. Remove it.</p>}
          <DishNote dish={item.name} note={item.note} hint={NOTE_HINT} onSave={(note) => pad.setNote(k, note)} />
          <div className="flex items-center justify-between gap-2">
            <QuantityStepper value={item.quantity} label={item.name} onChange={(n) => pad.setQuantity(k, n)} />
            <Button variant="remove" aria-label={`Remove ${item.name}`} onClick={() => pad.setQuantity(k, 0)}>
              Remove
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** The kitchen has to read an allergy before it accepts the order (ADR 0021). */
export function AllergyFields({ pad, error }: { pad: OrderPad; error?: string }) {
  return (
    <>
      <ChoiceRow type="checkbox" name="hasAllergy" label="Someone has a food allergy" checked={pad.hasAllergy} onChange={(event) => pad.setAllergyTicked(event.target.checked)} />
      {pad.hasAllergy && (
        <TextField
          label="What are they allergic to?"
          name="allergies"
          autoComplete="off"
          hint={pad.knownAllergy ? "Said with an earlier order. Check that it is still right." : "The kitchen has to read it before accepting."}
          defaultValue={pad.knownAllergy ?? undefined}
          required
          maxLength={200}
          error={error}
        />
      )}
    </>
  );
}

/** What the customer hands over, and the change. */
export function CashFields({ total, received, onChange, cash }: { total: number; received: string; onChange: (value: string) => void; cash: CashGiven }) {
  return (
    <div className="flex flex-col gap-3">
      <TextField label="Cash received (optional)" name="received" inputMode="decimal" autoComplete="off" value={received} onChange={(event) => onChange(event.target.value)} error={cash.problem} />
      <div className="flex flex-wrap gap-2">
        {likelyCash(total).map((amount) => (
          <Button key={amount} variant="secondary" onClick={() => onChange(penceToInput(amount))}>
            {formatPence(amount)}
          </Button>
        ))}
      </div>
      <p role="status" className="text-xl font-bold text-ink empty:hidden">
        {cash.changePence !== null && `Change: ${formatPence(cash.changePence)}`}
      </p>
    </div>
  );
}
