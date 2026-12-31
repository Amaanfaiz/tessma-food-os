-- How often one customer may use a code (ADR 0039). Null = no limit, which is what every existing code keeps.
ALTER TABLE "discounts" ADD COLUMN "max_uses_per_customer" INTEGER;
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_max_uses_per_customer" CHECK ("max_uses_per_customer" > 0);
