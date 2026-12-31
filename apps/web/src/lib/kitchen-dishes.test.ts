import { describe, expect, it } from "vitest";
import { priceNews, wantedPrice, type KitchenDish } from "./kitchen-dishes";

const dish = (over: Partial<KitchenDish> = {}): KitchenDish => ({
  id: "d1", name: "Burger", photo: null, pricePence: 900, brandPricePence: 900, soldOut: false, soldOutEverywhere: false, next: null, asked: null, declined: null, ...over,
});
const next = { pricePence: 1050, startsOn: "2026-07-15" };

describe("news about a kitchen's price", () => {
  it("says nothing when nothing is going on", () => expect(priceNews(dish())).toBeNull());

  it("says what was asked, agreed or refused", () => {
    expect(priceNews(dish({ next }))?.text).toBe("£10.50 from Wednesday 15 July 2026.");
    expect(priceNews(dish({ asked: { pricePence: 1100, by: "Mo" } }))).toEqual({ label: "Waiting for an admin", tone: "info", text: "Mo asked for £11.00." });
    expect(priceNews(dish({ next, asked: { pricePence: null, by: "Mo" } }))?.text).toBe("Mo asked for the brand’s price, £9.00. Already agreed: £10.50 from Wednesday 15 July 2026.");
    expect(priceNews(dish({ declined: { pricePence: 2000 } }))?.text).toBe("An admin said no to £20.00.");
    expect(priceNews(dish({ next, declined: { pricePence: 2000 } }))?.text).toBe("An admin said no to £20.00. Still coming: £10.50 from Wednesday 15 July 2026.");
  });

  it("names the brand's price", () => expect(wantedPrice(null, 900)).toBe("the brand’s price, £9.00"));
});
