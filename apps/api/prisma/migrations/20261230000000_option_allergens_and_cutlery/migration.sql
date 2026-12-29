-- A dip or topping has allergens of its own.
ALTER TABLE "modifiers" ADD COLUMN "allergens" "allergen"[] NOT NULL DEFAULT ARRAY[]::"allergen"[];

-- What the kitchen should pack with the order. Nothing unless the customer asks for it.
ALTER TABLE "orders" ADD COLUMN "cutlery_sets" INTEGER NOT NULL DEFAULT 0,
                     ADD COLUMN "napkins" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "orders" ADD CONSTRAINT "orders_cutlery_sets_range" CHECK ("cutlery_sets" BETWEEN 0 AND 20);
