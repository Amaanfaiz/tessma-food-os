-- AlterTable
ALTER TABLE "order_lines" ADD COLUMN     "note" VARCHAR(140);

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "allergies" VARCHAR(200),
ADD COLUMN     "delivery_note" VARCHAR(200);

-- Hand-written: rules the application also checks (ADR 0021).
ALTER TABLE "orders" ADD CONSTRAINT "orders_note_is_delivery" CHECK ("delivery_note" IS NULL OR "fulfilment" = 'delivery');
-- Empty would look like "no allergy" in one place and "has one" in another.
ALTER TABLE "orders" ADD CONSTRAINT "orders_allergies_not_blank" CHECK (btrim("allergies") <> '');
