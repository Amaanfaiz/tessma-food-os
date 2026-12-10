/**
 * SAMPLE MENU FOR THE DESIGN PREVIEW ONLY. Synthetic dishes, prices and allergens; not real
 * products and not for ordering. The real menu comes from the API on Days 5–6.
 */
import type { Allergen } from "@/lib/allergens";

export type SampleModifierGroup = {
  id: string;
  name: string;
  min: number;
  max: number;
  options: { id: string; name: string; priceDeltaPence: number }[];
};

export type SampleProduct = {
  id: string;
  name: string;
  description: string;
  pricePence: number;
  allergens: Allergen[];
  available: boolean;
  groups: SampleModifierGroup[];
};

export type SampleBrand = {
  slug: string;
  name: string;
  tagline: string;
  color: string;
  categories: { name: string; products: SampleProduct[] }[];
};

const size = (base: string): SampleModifierGroup => ({
  id: `${base}-size`,
  name: "Choose a size",
  min: 1,
  max: 1,
  options: [
    { id: `${base}-regular`, name: "Regular", priceDeltaPence: 0 },
    { id: `${base}-large`, name: "Large", priceDeltaPence: 200 },
  ],
});

const extras = (base: string, items: [string, number][]): SampleModifierGroup => ({
  id: `${base}-extras`,
  name: "Extras",
  min: 0,
  max: items.length,
  options: items.map(([name, priceDeltaPence], i) => ({ id: `${base}-x${i}`, name, priceDeltaPence })),
});

export const SAMPLE_BRANDS: SampleBrand[] = [
  {
    slug: "bunmob",
    name: "BUNMOB",
    tagline: "Smash burgers and loaded fries",
    color: "#b3261e",
    categories: [
      {
        name: "Burgers",
        products: [
          {
            id: "bm-double",
            name: "Double Smash Burger",
            description: "Two smashed patties, cheese, pickles, house sauce.",
            pricePence: 895,
            allergens: ["cereals_gluten", "milk", "mustard", "sesame"],
            available: true,
            groups: [extras("bm-double", [["Extra cheese", 80], ["Bacon", 150], ["Jalapeños", 60]])],
          },
          {
            id: "bm-single",
            name: "Classic Smash Burger",
            description: "One smashed patty, cheese, onions.",
            pricePence: 695,
            allergens: ["cereals_gluten", "milk", "sesame"],
            available: true,
            groups: [extras("bm-single", [["Extra cheese", 80], ["Bacon", 150]])],
          },
          {
            id: "bm-veg",
            name: "Halloumi Stack",
            description: "Grilled halloumi, roasted peppers, rocket.",
            pricePence: 795,
            allergens: ["cereals_gluten", "milk"],
            available: false,
            groups: [],
          },
        ],
      },
      {
        name: "Sides",
        products: [
          {
            id: "bm-fries",
            name: "Loaded Fries",
            description: "Fries, cheese sauce, crispy onions.",
            pricePence: 495,
            allergens: ["milk", "cereals_gluten"],
            available: true,
            groups: [size("bm-fries")],
          },
        ],
      },
    ],
  },
  {
    slug: "chickwave",
    name: "CHICKWAVE",
    tagline: "Fried and grilled chicken",
    color: "#9a5b00",
    categories: [
      {
        name: "Chicken",
        products: [
          {
            id: "cw-wings",
            name: "Wave Wings (6)",
            description: "Crispy wings tossed in a choice of glaze.",
            pricePence: 650,
            allergens: ["cereals_gluten", "soya"],
            available: true,
            groups: [
              {
                id: "cw-glaze",
                name: "Choose a glaze",
                min: 1,
                max: 1,
                options: [
                  { id: "cw-bbq", name: "Smoky BBQ", priceDeltaPence: 0 },
                  { id: "cw-hot", name: "Hot honey", priceDeltaPence: 0 },
                  { id: "cw-garlic", name: "Garlic parmesan", priceDeltaPence: 50 },
                ],
              },
            ],
          },
          {
            id: "cw-burger",
            name: "Crispy Chicken Burger",
            description: "Buttermilk chicken, slaw, pickles.",
            pricePence: 750,
            allergens: ["cereals_gluten", "eggs", "milk", "mustard"],
            available: true,
            groups: [],
          },
        ],
      },
    ],
  },
  {
    slug: "biryanism",
    name: "BIRYANISM",
    tagline: "Slow-cooked biryanis and sides",
    color: "#6b3fa0",
    categories: [
      {
        name: "Biryani",
        products: [
          {
            id: "by-chicken",
            name: "Chicken Dum Biryani",
            description: "Basmati rice layered with spiced chicken, sealed and slow-cooked.",
            pricePence: 1095,
            allergens: ["milk", "tree_nuts"],
            available: true,
            groups: [size("by-chicken"), extras("by-chicken", [["Raita", 120], ["Extra egg", 90]])],
          },
          {
            id: "by-veg",
            name: "Vegetable Biryani",
            description: "Seasonal vegetables, saffron rice, fried onions.",
            pricePence: 895,
            allergens: ["milk"],
            available: true,
            groups: [size("by-veg")],
          },
        ],
      },
    ],
  },
  {
    slug: "bch",
    name: "BCH",
    tagline: "Biryani and crispy chicken combos",
    color: "#0a665a",
    categories: [
      {
        name: "Combos",
        products: [
          {
            id: "bch-combo",
            name: "Biryani + Crispy Chicken Box",
            description: "Half portion of biryani with three crispy strips and a dip.",
            pricePence: 1195,
            allergens: ["cereals_gluten", "eggs", "milk"],
            available: true,
            groups: [],
          },
        ],
      },
    ],
  },
];
