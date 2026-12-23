-- CreateEnum
CREATE TYPE "offer_kind" AS ENUM ('birthday', 'nth_order');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "offer_kind" "offer_kind",
ADD COLUMN     "offer_pence" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "points_earned" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "points_pence" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "points_used" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "loyalty_settings" (
    "tenant_id" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL,
    "points_per_pound" INTEGER NOT NULL,
    "reward_points" INTEGER NOT NULL,
    "reward_pence" INTEGER NOT NULL,
    "birthday_percent" INTEGER NOT NULL,
    "birthday_days_around" INTEGER NOT NULL,
    "nth_order" INTEGER NOT NULL,
    "nth_order_percent" INTEGER NOT NULL,

    CONSTRAINT "loyalty_settings_pkey" PRIMARY KEY ("tenant_id")
);

-- AddForeignKey
ALTER TABLE "loyalty_settings" ADD CONSTRAINT "loyalty_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written: rules the application also checks (ADR 0016).
ALTER TABLE "loyalty_settings" ADD CONSTRAINT "loyalty_settings_ranges" CHECK (
  "points_per_pound" BETWEEN 1 AND 1000 AND "reward_points" BETWEEN 1 AND 100000 AND "reward_pence" BETWEEN 1 AND 10000
  AND "birthday_percent" BETWEEN 0 AND 50 AND "birthday_days_around" BETWEEN 0 AND 7
  AND "nth_order" BETWEEN 2 AND 100 AND "nth_order_percent" BETWEEN 0 AND 50
);
-- The money still adds up, now with loyalty offers and points.
ALTER TABLE "orders" DROP CONSTRAINT "orders_discount_adds_up";
ALTER TABLE "orders" ADD CONSTRAINT "orders_discount_adds_up"
  CHECK ("discount_pence" >= 0 AND "offer_pence" >= 0 AND "points_pence" >= 0
    AND "total_pence" = "subtotal_pence" - "discount_pence" - "offer_pence" - "points_pence"
    AND ("discount_pence" > 0) = ("discount_id" IS NOT NULL) AND ("discount_id" IS NULL) = ("discount_code" IS NULL)
    AND ("offer_pence" > 0) = ("offer_kind" IS NOT NULL)
    AND "points_used" >= 0 AND "points_earned" >= 0 AND ("points_pence" > 0) = ("points_used" > 0));
