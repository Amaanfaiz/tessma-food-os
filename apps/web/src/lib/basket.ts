/**
 * The basket kept in the customer's browser (ADR 0004). It stores what was chosen plus names for
 * display; prices here are estimates. The server re-prices everything before it is shown as a
 * total and again at checkout.
 */
export const MAX_QUANTITY = 20;
export const MAX_LINES = 50;
export const MAX_NOTE = 140;

export type BasketItem = {
  productId: string;
  optionIds: string[];
  quantity: number;
  name: string;
  optionNames: string[];
  brandSlug: string;
  brandName: string;
  brandColor: string;
  estimatePence: number; // per item, with options
  /** To show it in the basket. A basket from before these were kept has neither. */
  photo?: string | null;
  picture?: string | null;
  /** For the kitchen: "no onions". The same dish with another note is another line. */
  note?: string;
};

export const itemKey = (i: Pick<BasketItem, "productId" | "optionIds" | "note">) => `${i.productId}|${i.optionIds.join(",")}${i.note ? `|${i.note}` : ""}`;

/** On one line, as the kitchen gets it. Empty = no note. */
export const tidyNote = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, MAX_NOTE).trim() || undefined;

/** Allergies belong in their own box at the checkout, where the kitchen has to confirm them (ADR 0021). */
export const mentionsAllergy = (text: string | undefined) => /allerg|anaphyl|coeliac|celiac|epi-?pen/i.test(text ?? "");

/** Adds, or raises the quantity of the same dish with the same options. `added` is false when full. */
export function addItem(items: BasketItem[], item: BasketItem): { items: BasketItem[]; added: boolean } {
  const key = itemKey(item);
  const existing = items.find((i) => itemKey(i) === key);
  if (existing) {
    return {
      items: items.map((i) => (i === existing ? { ...i, ...item, quantity: Math.min(MAX_QUANTITY, i.quantity + item.quantity) } : i)),
      added: true,
    };
  }
  if (items.length >= MAX_LINES) return { items, added: false };
  return { items: [...items, { ...item, quantity: Math.min(MAX_QUANTITY, item.quantity) }], added: true };
}

/** 0 or less removes the line. */
export function setQuantity(items: BasketItem[], key: string, quantity: number): BasketItem[] {
  if (quantity <= 0) return items.filter((i) => itemKey(i) !== key);
  return items.map((i) => (itemKey(i) === key ? { ...i, quantity: Math.min(MAX_QUANTITY, Math.floor(quantity)) } : i));
}

/** Changes a line's note. If that makes it the same as another line, they become one. */
export function setNote(items: BasketItem[], key: string, note: string): BasketItem[] {
  const changed = items.find((i) => itemKey(i) === key);
  if (!changed) return items;
  const next = { ...changed, note: tidyNote(note) };
  const twin = items.find((i) => i !== changed && itemKey(i) === itemKey(next));
  // Two that don't fit in one line stay apart: a note must never cost someone their food.
  if (twin && twin.quantity + next.quantity > MAX_QUANTITY) return items;
  if (!twin) return items.map((i) => (i === changed ? next : i));
  return items.filter((i) => i !== changed).map((i) => (i === twin ? { ...i, quantity: i.quantity + next.quantity } : i));
}

/** Every line of one dish: with other options or another note it is another line. */
export const linesOf = (items: BasketItem[], productId: string) => items.filter((i) => i.productId === productId);

export const estimateTotal = (items: BasketItem[]) => items.reduce((n, i) => n + i.estimatePence * i.quantity, 0);
export const itemCount = (items: BasketItem[]) => items.reduce((n, i) => n + i.quantity, 0);

const isStr = (v: unknown): v is string => typeof v === "string";
const isOptionalStr = (v: unknown) => v === undefined || v === null || isStr(v);

/** Whatever is in storage may be old or edited by hand: keep only well-formed lines. */
export function parseBasket(raw: string | null): BasketItem[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  return data
    .filter(
      (i): i is BasketItem =>
        typeof i === "object" &&
        i !== null &&
        isStr(i.productId) &&
        Array.isArray(i.optionIds) &&
        i.optionIds.every(isStr) &&
        Number.isInteger(i.quantity) &&
        i.quantity >= 1 &&
        i.quantity <= MAX_QUANTITY &&
        isStr(i.name) &&
        Array.isArray(i.optionNames) &&
        i.optionNames.every(isStr) &&
        isStr(i.brandSlug) &&
        isStr(i.brandName) &&
        isStr(i.brandColor) &&
        Number.isInteger(i.estimatePence) &&
        isOptionalStr(i.photo) &&
        isOptionalStr(i.picture) &&
        (i.note === undefined || (isStr(i.note) && i.note.length <= MAX_NOTE)),
    )
    .slice(0, MAX_LINES);
}
