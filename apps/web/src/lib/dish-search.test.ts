import { describe, expect, it } from "vitest";
import { dietText } from "./diets";
import { dishesOf, findDishes, NO_FILTERS, popularDishes, readFilters, usefulFilters, writeFilters, type DishFilters } from "./dish-search";
import type { StorefrontMenu, StorefrontOptionGroup, StorefrontProduct } from "./storefront-types";

const dish = (name: string, over: Partial<StorefrontProduct> = {}): StorefrontProduct => ({
  id: name, name, description: "", pricePence: 600, allergens: [], diets: [], spice: [], picture: null, photo: null, isAvailable: true, optionGroups: [], ...over,
});
const menu = (brand: string, section: string, products: StorefrontProduct[]): StorefrontMenu => ({
  brand: { slug: brand.toLowerCase(), name: brand, description: "", primaryColor: "#000000", picture: null, photo: null },
  categories: [{ id: section, name: section, products }],
});
const option = (name: string, allergens: string[]) => ({ id: name, name, priceDeltaPence: 0, allergens });
const question = (minSelect: number, ...options: StorefrontOptionGroup["options"]): StorefrontOptionGroup => ({ id: "g", name: "Which?", minSelect, maxSelect: 1, options });

const all = [
  menu("Smoky", "Burgers", [
    dish("Loaded Burger", { description: "With chicken bacon.", pricePence: 950, allergens: ["milk"] }),
    dish("Grilled Chicken Burger", { pricePence: 800, diets: ["halal"], spice: ["mild", "hot"] }),
    dish("Fries", { pricePence: 300, diets: ["vegetarian", "vegan"], spice: ["not_spicy"] }),
  ]),
  menu("Rice House", "Biryani", [
    dish("Chicken Biryani", { isAvailable: false, diets: ["halal"], spice: ["hot"] }),
    dish("Paneer Biryani", { diets: ["vegetarian"], allergens: ["milk"] }),
    dish("Jalapeño Fries", { pricePence: 350 }),
  ]),
].flatMap(dishesOf);
const names = (part: Partial<DishFilters>) => findDishes(all, { ...NO_FILTERS, ...part }).map((d) => d.name);

describe("searching dishes", () => {
  it("AC-04-003-01: finds a word in every brand, names first and sold-out dishes last", () => {
    expect(names({ q: "chicken" })).toEqual(["Grilled Chicken Burger", "Loaded Burger", "Chicken Biryani"]);
  });

  it("needs every word, and looks at the brand and the section too", () => {
    expect(names({ q: "chicken burger" })).toEqual(["Grilled Chicken Burger", "Loaded Burger"]);
    expect(names({ q: "rice house fries" })).toEqual(["Jalapeño Fries"]);
  });

  it("doesn't mind capitals, accents, plurals, half a word or British and American names", () => {
    expect(names({ q: " BURGERS " })).toEqual(["Loaded Burger", "Grilled Chicken Burger", "Fries"]); // the fries are in the burger section
    expect(names({ q: "jalapeno" })).toEqual(["Jalapeño Fries"]);
    expect(names({ q: "bir" })).toEqual(["Paneer Biryani", "Jalapeño Fries", "Chicken Biryani"]);
    expect(names({ q: "chips" })).toEqual(["Fries", "Jalapeño Fries"]);
  });

  it("forgives a spelling mistake, but only when nothing matches exactly and never in a short word", () => {
    expect(names({ q: "biriyani" })).toEqual(names({ q: "biryani" }));
    expect(names({ q: "biriyani" })).toHaveLength(3);
    expect(names({ q: "chiken" })).toHaveLength(3);
    expect(names({ q: "fred" })).toEqual([]);
    expect(names({ q: "sushi" })).toEqual([]);
  });

  it("AC-04-003-02 and 04: a food filter shows only confirmed dishes, never one nobody has checked", () => {
    expect(names({ diets: ["vegetarian"] })).toEqual(["Fries", "Paneer Biryani"]);
    expect(names({ diets: ["vegan"] })).toEqual(["Fries"]);
    expect(names({ diets: ["vegetarian", "halal"] })).toEqual([]);
    expect(names({ spice: ["mild"] })).toEqual(["Grilled Chicken Burger"]);
    expect(names({ spice: ["mild", "not_spicy"] })).toEqual(["Grilled Chicken Burger", "Fries"]);
  });

  it("filters below a price, and sorts by price with sold-out dishes still last", () => {
    expect(names({ maxPence: 800 })).toEqual(["Fries", "Paneer Biryani", "Jalapeño Fries", "Chicken Biryani"]);
    expect(names({ sort: "high" })).toEqual(["Loaded Burger", "Grilled Chicken Burger", "Paneer Biryani", "Jalapeño Fries", "Fries", "Chicken Biryani"]);
  });

  it("leaves out an allergen that every answer to a required question has, and names the ones only some choices add", () => {
    const [stuck, free, extra] = dishesOf(
      menu("X", "Y", [
        dish("Stuck", { optionGroups: [question(1, option("Mayo", ["eggs"]), option("Aioli", ["eggs", "mustard"]))] }),
        dish("Free", { optionGroups: [question(1, option("Mayo", ["eggs"]), option("None", []))] }),
        dish("Extra", { optionGroups: [question(0, option("Mayo", ["eggs"]))] }),
      ]),
    );
    expect([stuck.allergens, stuck.someChoices]).toEqual([["eggs"], ["mustard"]]);
    expect([free.allergens, free.someChoices]).toEqual([[], ["eggs"]]);
    expect(extra.someChoices).toEqual(["eggs"]);
    expect(findDishes([stuck, free, extra], { ...NO_FILTERS, without: ["eggs"] }).map((d) => d.name)).toEqual(["Free", "Extra"]);
  });

  it("offers popular dishes that still fit the food filters, and no sold-out ones", () => {
    const popular = ["Chicken Biryani", "Paneer Biryani", "Fries"];
    const of = (part: Partial<DishFilters>) => popularDishes(all, popular, { ...NO_FILTERS, ...part }).map((d) => d.name);
    expect(of({ q: "sushi" })).toEqual(["Paneer Biryani", "Fries"]);
    expect(of({ q: "sushi", without: ["milk"] })).toEqual(["Fries"]);
  });

  it("shows only filters that can find something", () => {
    expect(usefulFilters(all)).toEqual({ diets: ["vegetarian", "vegan", "halal"], spice: ["not_spicy", "mild", "hot"], prices: [500, 800], allergens: ["milk"] });
    expect(usefulFilters([])).toEqual({ diets: [], spice: [], prices: [], allergens: [] });
  });
});

describe("filters in the address", () => {
  it("come back as they were, and leave the rest alone", () => {
    const f: DishFilters = { q: "naan bread", diets: ["vegan"], spice: ["mild", "hot"], maxPence: 800, without: ["milk"], sort: "low" };
    const text = writeFilters(f, "from=home&q=old");
    expect(readFilters(new URLSearchParams(text))).toEqual(f);
    expect(new URLSearchParams(text).get("from")).toBe("home");
    expect(writeFilters(NO_FILTERS, text)).toBe("from=home");
  });

  it("anything unknown is ignored", () => {
    expect(readFilters(new URLSearchParams("diet=keto,vegan,vegan&spice=toString&under=7&without=x&sort=worst"))).toEqual({ ...NO_FILTERS, diets: ["vegan"] });
  });
});

it("says what a dish suits: vegan includes vegetarian, and heat only if every version is hot", () => {
  expect(dietText(["vegetarian", "vegan", "halal"], ["not_spicy"])).toBe("Vegan · Halal");
  expect(dietText([], ["mild", "hot"])).toBe("");
  expect(dietText([], ["hot"])).toBe("Hot");
  expect(dietText(["vegetarian"], ["medium", "hot"])).toBe("Vegetarian · Medium spicy");
});
