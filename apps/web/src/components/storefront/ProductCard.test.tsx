import { existsSync, readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PhotoField, PictureField } from "@/components/staff/PictureField";
import { PHOTOS, PHOTO_WIDTHS } from "@/lib/photos";
import { PICTURES } from "@/lib/pictures";
import type { StorefrontProduct } from "@/lib/storefront-types";
import { ProductCard } from "./ProductCard";

const brand = { slug: "b", name: "Brand", description: "", primaryColor: "#b3261e", picture: null, photo: null };
const dish: StorefrontProduct = {
  id: "p",
  name: "Onion Rings",
  description: "Crisp.",
  pricePence: 400,
  allergens: ["milk"], diets: [], spice: [],
  picture: "onion_rings", photo: null,
  isAvailable: true,
  optionGroups: [],
};
const show = (over: Partial<StorefrontProduct>) => render(<ProductCard product={{ ...dish, ...over }} brand={brand} locationSlug="k" />).container;

describe("ProductCard", () => {
  it("shows the dish's drawing, hidden from screen readers: the name says it already", () => {
    const image = show({}).querySelector("img");
    expect(image?.getAttribute("src")).toBe("/pictures/food/onion_rings.svg");
    expect(image?.getAttribute("alt")).toBe("");
    expect(screen.getByRole("button", { name: "Add Onion Rings" })).toBeTruthy();
  });

  it("works without a drawing, and with one this version doesn't know", () => {
    expect(show({ picture: null }).querySelector("img")).toBeNull();
    expect(show({ picture: "../../secret" }).querySelector("img")).toBeNull();
    expect(show({ picture: "toString" }).querySelector("img")).toBeNull();
  });

  it("shows a photo instead of the drawing, also hidden from screen readers", () => {
    const images = show({ photo: "smash_burger" }).querySelectorAll("img");
    expect(images).toHaveLength(1);
    expect(images[0].getAttribute("src")).toBe("/photos/smash_burger-1600.webp");
    expect(images[0].getAttribute("srcset")).toContain("/photos/smash_burger-480.webp ");
    expect(images[0].getAttribute("alt")).toBe("");
  });

  it("falls back to the drawing for a photo this version doesn't know", () => {
    for (const photo of ["../../secret", "toString", "https://example.com/a"]) {
      expect(show({ photo }).querySelector("img")?.getAttribute("src")).toBe("/pictures/food/onion_rings.svg");
    }
  });

  it("a sold-out dish keeps its price and allergens but can't be added", () => {
    show({ isAvailable: false });
    expect(screen.getByText("Sold out")).toBeTruthy();
    expect(screen.getByText("£4.00")).toBeTruthy();
    expect(screen.getByText(/Milk/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("the drawings", () => {
  it("every one that can be chosen exists", () => {
    for (const key of Object.keys(PICTURES)) expect(existsSync(`public/pictures/food/${key}.svg`), key).toBe(true);
  });

  it("staff choose one by name, or none", () => {
    render(<PictureField value="naan" hint="Pick one." />);
    expect(screen.getByRole<HTMLInputElement>("radio", { name: "Naan" }).checked).toBe(true);
    expect(screen.getAllByRole("radio")).toHaveLength(Object.keys(PICTURES).length + 1);
    expect(screen.getByRole("radio", { name: "No picture" }).getAttribute("value")).toBe("");
  });
});

describe("the photos", () => {
  it("every one that can be chosen exists, and its source is written down", () => {
    const sources = readFileSync("public/photos/SOURCES.md", "utf8");
    for (const key of Object.keys(PHOTOS)) {
      for (const width of PHOTO_WIDTHS) expect(existsSync(`public/photos/${key}-${width}.webp`), key).toBe(true);
      expect(sources, key).toContain(`| ${key} |`);
    }
  });

  it("staff choose one by name, or none", () => {
    render(<PhotoField value={null} hint="Pick one." />);
    expect(screen.getByRole<HTMLInputElement>("radio", { name: "No photo" }).checked).toBe(true);
    expect(screen.getAllByRole("radio")).toHaveLength(Object.keys(PHOTOS).length + 1);
  });
});
