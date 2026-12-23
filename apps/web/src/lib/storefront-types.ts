/** Shapes the public storefront API returns (no internal fields). Safe for client components. */
export type StorefrontBrand = { slug: string; name: string; description: string; primaryColor: string };
export type StorefrontLocation = {
  slug: string;
  name: string;
  addressLine1: string;
  city: string;
  postcode: string;
  brands: StorefrontBrand[];
};
export type StorefrontInfo = { name: string; locations: StorefrontLocation[] };
export type StorefrontOptionGroup = {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: { id: string; name: string; priceDeltaPence: number }[];
};
export type StorefrontProduct = {
  id: string;
  name: string;
  description: string;
  pricePence: number;
  allergens: string[];
  isAvailable: boolean;
  optionGroups: StorefrontOptionGroup[];
};
export type StorefrontMenu = {
  brand: StorefrontBrand;
  categories: { id: string; name: string; products: StorefrontProduct[] }[];
};

export type BasketLineInput = { productId: string; optionIds: string[]; quantity: number };
export type PricedLine = {
  productId: string;
  name: string;
  brand: { slug: string; name: string };
  options: { id: string; name: string; priceDeltaPence: number }[];
  optionIds: string[];
  quantity: number;
  unitPricePence: number;
  lineTotalPence: number;
  discountPence: number;
  vatPence: number;
  problem: { code: string; message: string } | null;
};
export type PricedBasket = {
  lines: PricedLine[];
  itemCount: number;
  subtotalPence: number;
  /** The code the customer typed. With a problem it takes nothing off. */
  discount: { code: string; problem: string | null } | null;
  discountPence: number;
  /** What the customer pays. */
  totalPence: number;
  vatPence: number;
  canCheckout: boolean;
};
export type OrderDiscount = { code: string; amountPence: number };

export type CollectionSlots = { timeZone: string; days: { date: string; slots: string[] }[] };
export type OrderStatus = "pending_payment" | "placed" | "accepted" | "preparing" | "ready" | "completed" | "cancelled";
export type CustomerOrder = {
  id: string;
  reference: string;
  status: OrderStatus;
  location: { slug: string; name: string; addressLine1: string; city: string; postcode: string; timeZone: string };
  collectionAt: string;
  lines: { name: string; brandName: string; options: string[]; quantity: number; lineTotalPence: number }[];
  subtotalPence: number;
  discount: OrderDiscount | null;
  totalPence: number;
  vatPence: number;
  /** Already rated. */
  feedbackSent: boolean;
};
