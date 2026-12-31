-- What a dish suits and how spicy it can be, as confirmed by an admin (ADR 0042). Empty = nobody has confirmed it.
CREATE TYPE "diet" AS ENUM ('vegetarian', 'vegan', 'halal');
CREATE TYPE "spice" AS ENUM ('not_spicy', 'mild', 'medium', 'hot');

ALTER TABLE "products"
  ADD COLUMN "diets" "diet"[] NOT NULL DEFAULT ARRAY[]::"diet"[],
  ADD COLUMN "spice" "spice"[] NOT NULL DEFAULT ARRAY[]::"spice"[];

-- A diet can never contradict the allergens, whoever writes the row. Vegan dishes are vegetarian too.
ALTER TABLE "products"
  ADD CONSTRAINT "products_vegan_is_vegetarian" CHECK (NOT ('vegan' = ANY ("diets")) OR 'vegetarian' = ANY ("diets")),
  ADD CONSTRAINT "products_vegetarian_allergens" CHECK (NOT ('vegetarian' = ANY ("diets")) OR NOT ("allergens" && ARRAY['fish', 'crustaceans', 'molluscs']::"allergen"[])),
  ADD CONSTRAINT "products_vegan_allergens" CHECK (NOT ('vegan' = ANY ("diets")) OR NOT ("allergens" && ARRAY['milk', 'eggs']::"allergen"[]));
