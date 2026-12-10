/**
 * The basket kept in the customer's browser (ADR 0004). It stores what was chosen plus names for
 * display; prices here are estimates. The server re-prices everything before it is shown as a
 * total and again at checkout.
 */
export const MAX_QUANTITY = 20;
export const MAX_LINES = 50;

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
};

export const itemKey = (i: Pick<BasketItem, "productId" | "optionIds">) => `${i.productId}|${i.optionIds.join(",")}`;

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

export const estimateTotal = (items: BasketItem[]) => items.reduce((n, i) => n + i.estimatePence * i.quantity, 0);
export const itemCount = (items: BasketItem[]) => items.reduce((n, i) => n + i.quantity, 0);

const isStr = (v: unknown): v is string => typeof v === "string";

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
        Number.isInteger(i.estimatePence),
    )
    .slice(0, MAX_LINES);
}
