-- CreateEnum
CREATE TYPE "fulfilment" AS ENUM ('collection', 'delivery');

-- AlterEnum
ALTER TYPE "order_status" ADD VALUE 'out_for_delivery';

-- AlterTable
ALTER TABLE "locations" ADD COLUMN     "delivery_vat_rate_bps" INTEGER NOT NULL DEFAULT 2000;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "deliver_from" TIMESTAMPTZ(3),
ADD COLUMN     "deliver_until" TIMESTAMPTZ(3),
ADD COLUMN     "delivery_city" VARCHAR(80),
ADD COLUMN     "delivery_fee_pence" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "delivery_line1" VARCHAR(120),
ADD COLUMN     "delivery_line2" VARCHAR(120),
ADD COLUMN     "delivery_postcode" VARCHAR(10),
ADD COLUMN     "delivery_vat_rate_bps" INTEGER,
ADD COLUMN     "fulfilment" "fulfilment" NOT NULL DEFAULT 'collection';

-- Hand-written: rules the application also checks (ADR 0019).
ALTER TABLE "locations" ADD CONSTRAINT "locations_delivery_vat_rate_range" CHECK ("delivery_vat_rate_bps" BETWEEN 0 AND 10000);
-- The delivery fee is now part of the total.
ALTER TABLE "orders" DROP CONSTRAINT "orders_discount_adds_up";
ALTER TABLE "orders" ADD CONSTRAINT "orders_discount_adds_up"
  CHECK ("discount_pence" >= 0 AND "offer_pence" >= 0 AND "points_pence" >= 0 AND "delivery_fee_pence" >= 0
    AND "total_pence" = "subtotal_pence" - "discount_pence" - "offer_pence" - "points_pence" + "delivery_fee_pence"
    AND ("discount_pence" > 0) = ("discount_id" IS NOT NULL) AND ("discount_id" IS NULL) = ("discount_code" IS NULL)
    AND ("offer_pence" > 0) = ("offer_kind" IS NOT NULL)
    AND "points_used" >= 0 AND "points_earned" >= 0 AND ("points_pence" > 0) = ("points_used" > 0));
-- A delivery has a whole address, a time and a VAT rate; a collected order has none of it.
ALTER TABLE "orders" ADD CONSTRAINT "orders_delivery_complete" CHECK (
  CASE "fulfilment" WHEN 'delivery'
    THEN "delivery_line1" IS NOT NULL AND "delivery_city" IS NOT NULL AND "delivery_postcode" IS NOT NULL AND "delivery_vat_rate_bps" IS NOT NULL
      AND "deliver_from" IS NOT NULL AND "deliver_until" IS NOT NULL AND "deliver_from" >= "collection_at" AND "deliver_until" >= "deliver_from"
    ELSE num_nonnulls("delivery_line1", "delivery_line2", "delivery_city", "delivery_postcode", "delivery_vat_rate_bps", "deliver_from", "deliver_until") = 0
      AND "delivery_fee_pence" = 0
      AND "status"::text <> 'out_for_delivery' -- as text: a new value can't be used in the migration that adds it
  END);
