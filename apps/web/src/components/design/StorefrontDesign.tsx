"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AllergenList } from "@/components/ui/AllergenList";
import { Badge } from "@/components/ui/Badge";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Price } from "@/components/ui/Price";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { EmptyState } from "@/components/ui/states";
import { SAMPLE_BRANDS, type SampleBrand, type SampleProduct } from "@/design/sample-menu";
import { defaultSelections, selectionErrors, unitPricePence, type Selections } from "@/design/sample-pricing";
import { formatPence, formatPriceDelta } from "@/lib/money";

type BasketLine = {
  key: string;
  brand: SampleBrand;
  productName: string;
  options: string[];
  unitPence: number;
  quantity: number;
};

/**
 * DESIGN PREVIEW of the customer storefront (Days 6–7): multi-brand browsing, product options and
 * one basket across brands. Uses the synthetic sample menu and keeps the basket in memory only.
 */
export function StorefrontDesign() {
  const [brandSlug, setBrandSlug] = useState(SAMPLE_BRANDS[0].slug);
  const [basket, setBasket] = useState<BasketLine[]>([]);
  const [editing, setEditing] = useState<{ product: SampleProduct; brand: SampleBrand } | null>(null);
  const brand = SAMPLE_BRANDS.find((b) => b.slug === brandSlug) ?? SAMPLE_BRANDS[0];
  const itemCount = basket.reduce((n, l) => n + l.quantity, 0);

  function add(line: Omit<BasketLine, "key">) {
    const key = `${line.brand.slug}|${line.productName}|${line.options.join(",")}`;
    setBasket((lines) =>
      lines.some((l) => l.key === key)
        ? lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(20, l.quantity + line.quantity) } : l))
        : [...lines, { ...line, key }],
    );
  }

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div>
            <p className="font-bold text-ink">Altrincham Kitchen</p>
            <p className="text-sm text-ink-muted">Collection · ready in about 20 min</p>
          </div>
          <a href="#basket" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border-strong px-4 font-semibold text-ink hover:bg-canvas">
            Basket <span className="rounded-full bg-primary-600 px-2 text-sm text-on-primary">{itemCount}</span>
            <span className="sr-only">{itemCount === 1 ? "item" : "items"}</span>
          </a>
        </div>
        <nav aria-label="Brands" className="mx-auto max-w-6xl overflow-x-auto px-4 pb-3">
          <ul className="flex gap-2">
            {SAMPLE_BRANDS.map((b) => (
              <li key={b.slug}>
                <BrandTheme color={b.color}>
                  <button
                    type="button"
                    aria-pressed={b.slug === brand.slug}
                    onClick={() => setBrandSlug(b.slug)}
                    className="min-h-11 whitespace-nowrap rounded-full border-2 border-accent px-4 font-semibold text-ink aria-pressed:bg-accent aria-pressed:text-on-accent"
                  >
                    {b.name}
                  </button>
                </BrandTheme>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[1fr_22rem]">
        <BrandTheme color={brand.color} className="space-y-6">
          <section aria-labelledby="brand-title" className="rounded-lg bg-accent p-6 text-on-accent">
            <h1 id="brand-title" className="text-3xl font-bold">
              {brand.name}
            </h1>
            <p className="mt-1 text-lg">{brand.tagline}</p>
          </section>

          {brand.categories.map((category) => (
            <section key={category.name} aria-labelledby={`cat-${brand.slug}-${category.name}`} className="space-y-3">
              <h2 id={`cat-${brand.slug}-${category.name}`} className="text-xl font-bold text-ink">
                {category.name}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {category.products.map((product) => (
                  <li key={product.id}>
                    <Card className="flex h-full flex-col gap-2">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-lg font-semibold text-ink">{product.name}</h3>
                        {!product.available && <Badge tone="danger">Sold out</Badge>}
                      </div>
                      <p className="text-ink-muted">{product.description}</p>
                      <AllergenList allergens={product.allergens} />
                      <div className="mt-auto flex items-center justify-between gap-3 pt-2">
                        <Price pence={product.pricePence} className="text-lg" />
                        <Button
                          variant="accent"
                          disabled={!product.available}
                          onClick={() => setEditing({ product, brand })}
                          aria-label={product.available ? `Add ${product.name}` : `${product.name} is sold out`}
                        >
                          {product.available ? "Add" : "Sold out"}
                        </Button>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </BrandTheme>

        <aside id="basket" aria-labelledby="basket-title" className="lg:sticky lg:top-36 lg:self-start">
          <Card className="space-y-4">
            <h2 id="basket-title" className="text-xl font-bold text-ink">
              Your basket
            </h2>
            <Basket basket={basket} setBasket={setBasket} />
          </Card>
        </aside>
      </div>

      {editing && (
        <ProductOptions
          product={editing.product}
          brand={editing.brand}
          onClose={() => setEditing(null)}
          onAdd={(line) => {
            add(line);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function Basket({ basket, setBasket }: { basket: BasketLine[]; setBasket: (f: (l: BasketLine[]) => BasketLine[]) => void }) {
  if (basket.length === 0) {
    return <EmptyState title="Your basket is empty">Add dishes from any brand. They arrive together.</EmptyState>;
  }
  const brands = [...new Map(basket.map((l) => [l.brand.slug, l.brand])).values()];
  const subtotal = basket.reduce((sum, l) => sum + l.unitPence * l.quantity, 0);
  return (
    <>
      {brands.map((b) => (
        <BrandTheme key={b.slug} color={b.color}>
          <section aria-label={`${b.name} items`} className="space-y-3 border-l-4 border-accent pl-3">
            <p className="font-semibold text-ink">{b.name}</p>
            <ul className="space-y-3">
              {basket
                .filter((l) => l.brand.slug === b.slug)
                .map((line) => (
                  <li key={line.key} className="space-y-1">
                    <div className="flex justify-between gap-2">
                      <p className="font-medium text-ink">{line.productName}</p>
                      <Price pence={line.unitPence * line.quantity} />
                    </div>
                    {line.options.length > 0 && <p className="text-sm text-ink-muted">{line.options.join(", ")}</p>}
                    <div className="flex items-center justify-between gap-2">
                      <QuantityStepper
                        value={line.quantity}
                        label={line.productName}
                        onChange={(q) => setBasket((ls) => ls.map((l) => (l.key === line.key ? { ...l, quantity: q } : l)))}
                      />
                      <Button variant="ghost" onClick={() => setBasket((ls) => ls.filter((l) => l.key !== line.key))}>
                        Remove<span className="sr-only"> {line.productName}</span>
                      </Button>
                    </div>
                  </li>
                ))}
            </ul>
          </section>
        </BrandTheme>
      ))}
      <div className="flex justify-between border-t border-border pt-3 text-lg">
        <span className="font-semibold">Subtotal</span>
        <Price pence={subtotal} />
      </div>
      <Button fullWidth size="lg" disabled aria-describedby="checkout-note">
        Go to checkout
      </Button>
      <p id="checkout-note" className="text-sm text-ink-muted">
        Design preview: checkout is built on Day 8.
      </p>
    </>
  );
}

function ProductOptions({
  product,
  brand,
  onClose,
  onAdd,
}: {
  product: SampleProduct;
  brand: SampleBrand;
  onClose: () => void;
  onAdd: (line: Omit<BasketLine, "key">) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [selections, setSelections] = useState<Selections>(() => defaultSelections(product));
  const [quantity, setQuantity] = useState(1);
  const [showErrors, setShowErrors] = useState(false);
  const errors = selectionErrors(product.groups, selections);
  const unit = unitPricePence(product, selections);

  // Native modal dialog: traps focus, closes on Escape, returns focus to the opener.
  // No close() in a cleanup: React's dev double-run would fire onClose and unmount the dialog.
  // Unmounting removes it from the page, which ends the modal anyway.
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

  function submit() {
    if (Object.keys(errors).length > 0) {
      setShowErrors(true);
      return;
    }
    const chosen = product.groups.flatMap((g) => g.options.filter((o) => (selections[g.id] ?? []).includes(o.id)).map((o) => o.name));
    onAdd({ brand, productName: product.name, options: chosen, unitPence: unit, quantity });
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-lg p-0 shadow-raised backdrop:bg-ink/50"
    >
      <BrandTheme color={brand.color} className="space-y-5 p-5">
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
        <p className="text-ink-muted">{product.description}</p>
        <AllergenList allergens={product.allergens} />

        {product.groups.map((g) => {
          const single = g.max === 1;
          const error = showErrors ? errors[g.id] : undefined;
          return (
            <fieldset key={g.id} aria-describedby={error ? `${id}-${g.id}-error` : undefined} className="space-y-2">
              <legend className="font-semibold text-ink">
                {g.name}{" "}
                <span className="font-normal text-ink-muted">({g.min >= 1 ? "required" : `optional, up to ${g.max}`})</span>
              </legend>
              {g.options.map((o) => (
                <label key={o.id} className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md border border-border px-3 has-checked:border-accent">
                  <span className="flex items-center gap-3">
                    <input
                      type={single ? "radio" : "checkbox"}
                      name={g.id}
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
          <Button variant="accent" size="lg" onClick={submit}>
            Add {quantity} · {formatPence(unit * quantity)}
          </Button>
        </div>
      </BrandTheme>
    </dialog>
  );
}
