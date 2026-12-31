"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { askPriceAction, setSoldOutAction, withdrawPriceAction } from "@/app/staff/dish-actions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DishImage } from "@/components/ui/FoodPhoto";
import { FormAlert } from "@/components/ui/FormAlert";
import { ErrorState } from "@/components/ui/states";
import { TextField } from "@/components/ui/TextField";
import { initialFormState } from "@/lib/forms";
import { priceNews, type KitchenDish } from "@/lib/kitchen-dishes";
import { formatPence, penceToInput } from "@/lib/money";

const OFFLINE = { ok: false as const, message: "No connection. Check the page and try again." };

/** What this person may do with prices: an admin sets them, a manager asks an admin, a brand manager only sees them. */
type Pricing = "set" | "ask" | "view";

/** A dish in one kitchen: sold out at once, and its own price. */
export function KitchenDishRow({ locationId, dish, pricing }: { locationId: string; dish: KitchenDish; pricing: Pricing }) {
  const [busy, setBusy] = useState<"sold-out" | "price" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const priceButton = useRef<HTMLButtonElement>(null);
  const news = priceNews(dish);
  const isOff = dish.soldOut || dish.soldOutEverywhere;

  async function run(what: "sold-out" | "price", work: () => Promise<{ ok: true } | { ok: false; message: string }>) {
    setBusy(what);
    setProblem(null);
    const result = await work().catch(() => OFFLINE);
    if (!result.ok) setProblem(result.message);
    setBusy(null);
  }
  function close() {
    setOpen(false);
    priceButton.current?.focus();
  }

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
          <DishImage photo={dish.photo} picture={null} sizes="56px" className="size-14" />
          <div className="flex min-w-0 flex-col items-start gap-1">
            <h3 className="font-semibold text-ink">{dish.name}</h3>
            <p className="text-ink">
              {formatPence(dish.pricePence)}
              {dish.pricePence !== dish.brandPricePence && <span className="text-sm text-ink-muted"> · brand price {formatPence(dish.brandPricePence)}</span>}
            </p>
            {isOff && <Badge tone="warning">{dish.soldOutEverywhere ? "Sold out in every kitchen" : "Sold out here"}</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!dish.soldOutEverywhere && (
            <Button variant="secondary" aria-label={`${dish.soldOut ? "Back on the menu" : "Mark sold out"}: ${dish.name}`} loading={busy === "sold-out"} loadingLabel="Saving…" onClick={() => run("sold-out", () => setSoldOutAction(locationId, dish.id, !dish.soldOut))}>
              {dish.soldOut ? "Back on the menu" : "Mark sold out"}
            </Button>
          )}
          {pricing !== "view" && (
            <Button ref={priceButton} variant="ghost" aria-label={`Change price: ${dish.name}`} aria-expanded={open} onClick={() => setOpen(!open)}>
              Change price
            </Button>
          )}
        </div>
      </div>
      {news && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Badge tone={news.tone}>{news.label}</Badge>
          <p className="text-sm text-ink">{news.text}</p>
          {dish.asked && pricing !== "view" && (
            <Button variant="ghost" aria-label={`Take it back: the new price of ${dish.name}`} loading={busy === "price"} loadingLabel="Saving…" onClick={() => run("price", () => withdrawPriceAction(locationId, dish.id))}>
              Take it back
            </Button>
          )}
        </div>
      )}
      {problem && <ErrorState title={problem} />}
      {open && <PriceForm locationId={locationId} dish={dish} isAdmin={pricing === "set"} onDone={close} />}
    </div>
  );
}

function PriceForm({ locationId, dish, isAdmin, onDone }: { locationId: string; dish: KitchenDish; isAdmin: boolean; onDone: () => void }) {
  const [state, action, pending] = useActionState(askPriceAction.bind(null, locationId, dish.id), initialFormState);
  const isSaved = state.status === "saved";
  useEffect(() => {
    if (isSaved) onDone();
    // Only when the answer comes in, not when the row draws again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSaved]);
  const hasOwnPrice = (dish.next?.pricePence ?? dish.pricePence) !== dish.brandPricePence;
  return (
    <form key={state.attempt} action={action} noValidate className="flex flex-col gap-3 border-t border-border pt-3">
      <FormAlert state={state} />
      <div className="max-w-sm">
        <TextField
          label="New price in this kitchen (£)"
          hint={isAdmin ? "Starts tomorrow, before the kitchen opens." : "An admin has to say yes. It then starts the next morning."}
          name="price"
          inputMode="decimal"
          autoFocus
          defaultValue={state.values?.price ?? penceToInput(dish.next?.pricePence ?? dish.pricePence)}
          error={state.fieldErrors?.price}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          {isAdmin ? "Save price" : "Ask an admin"}
        </Button>
        {hasOwnPrice && (
          <Button type="submit" name="use" value="brand" variant="secondary" disabled={pending}>
            Use the brand’s {formatPence(dish.brandPricePence)}
          </Button>
        )}
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
