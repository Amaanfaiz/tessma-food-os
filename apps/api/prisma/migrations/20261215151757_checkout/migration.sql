/*
  Warnings:

  - You are about to drop the column `customer_email` on the `orders` table. All the data in the column will be lost.
  - Added the required column `collection_at` to the `orders` table without a default value. This is not possible if the table is not empty.
  - Added the required column `customer_phone` to the `orders` table without a default value. This is not possible if the table is not empty.
  - Added the required column `request_hash` to the `orders` table without a default value. This is not possible if the table is not empty.

  Safe: there was no way to create an order before Day 8, so `orders` is empty everywhere.
*/
-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('pending', 'succeeded', 'failed');

-- AlterTable
ALTER TABLE "locations" ADD COLUMN     "collection_days_ahead" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "collection_lead_minutes" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN     "collection_slot_minutes" INTEGER NOT NULL DEFAULT 15;

-- AlterTable
ALTER TABLE "orders" DROP COLUMN "customer_email",
ADD COLUMN     "collection_at" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "customer_phone" VARCHAR(20) NOT NULL,
ADD COLUMN     "request_hash" CHAR(64) NOT NULL;

-- CreateTable
CREATE TABLE "opening_hours" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "opens_minute" INTEGER NOT NULL,
    "closes_minute" INTEGER NOT NULL,

    CONSTRAINT "opening_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "provider" VARCHAR(40) NOT NULL,
    "provider_reference" VARCHAR(255),
    "status" "payment_status" NOT NULL DEFAULT 'pending',
    "amount_pence" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "opening_hours_tenant_id_location_id_weekday_key" ON "opening_hours"("tenant_id", "location_id", "weekday");

-- CreateIndex
CREATE UNIQUE INDEX "payments_tenant_id_order_id_key" ON "payments"("tenant_id", "order_id");

-- AddForeignKey
ALTER TABLE "opening_hours" ADD CONSTRAINT "opening_hours_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opening_hours" ADD CONSTRAINT "opening_hours_tenant_id_location_id_fkey" FOREIGN KEY ("tenant_id", "location_id") REFERENCES "locations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_tenant_id_order_id_fkey" FOREIGN KEY ("tenant_id", "order_id") REFERENCES "orders"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules the database keeps even if the API is bypassed
ALTER TABLE "opening_hours" ADD CONSTRAINT "opening_hours_weekday_range" CHECK ("weekday" BETWEEN 1 AND 7);
ALTER TABLE "opening_hours" ADD CONSTRAINT "opening_hours_period_valid"
  CHECK ("opens_minute" >= 0 AND "opens_minute" < "closes_minute" AND "closes_minute" <= 1440);
ALTER TABLE "locations" ADD CONSTRAINT "locations_collection_rules_range"
  CHECK ("collection_lead_minutes" BETWEEN 0 AND 240 AND "collection_slot_minutes" BETWEEN 5 AND 120 AND "collection_days_ahead" BETWEEN 0 AND 14);
ALTER TABLE "orders" ADD CONSTRAINT "orders_money_not_negative"
  CHECK ("subtotal_pence" >= 0 AND "vat_pence" >= 0 AND "total_pence" >= 0);
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_amounts_valid"
  CHECK ("quantity" >= 1 AND "unit_price_pence" >= 0 AND "line_total_pence" = "unit_price_pence" * "quantity");
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_not_negative" CHECK ("amount_pence" >= 0);
