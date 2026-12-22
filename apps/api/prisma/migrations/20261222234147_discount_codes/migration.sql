-- CreateEnum
CREATE TYPE "discount_kind" AS ENUM ('percent', 'amount');

-- AlterTable
ALTER TABLE "order_lines" ADD COLUMN     "discount_pence" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "discount_code" VARCHAR(20),
ADD COLUMN     "discount_id" UUID,
ADD COLUMN     "discount_pence" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "discounts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "kind" "discount_kind" NOT NULL,
    "value" INTEGER NOT NULL,
    "min_spend_pence" INTEGER NOT NULL DEFAULT 0,
    "first_day" DATE NOT NULL,
    "last_day" DATE,
    "max_uses" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "discounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "discounts_tenant_id_id_key" ON "discounts"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "discounts_tenant_id_code_key" ON "discounts"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "orders_tenant_id_discount_id_idx" ON "orders"("tenant_id", "discount_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_tenant_id_discount_id_fkey" FOREIGN KEY ("tenant_id", "discount_id") REFERENCES "discounts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: rules the application also checks (ADR 0012).
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_value_range"
  CHECK (("kind" = 'percent' AND "value" BETWEEN 1 AND 99) OR ("kind" = 'amount' AND "value" > 0 AND "min_spend_pence" > "value"));
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_limits_valid"
  CHECK ("min_spend_pence" >= 0 AND ("max_uses" IS NULL OR "max_uses" > 0) AND ("last_day" IS NULL OR "last_day" >= "first_day"));
-- The money adds up, and an order with a discount says which one.
ALTER TABLE "orders" ADD CONSTRAINT "orders_discount_adds_up"
  CHECK ("discount_pence" >= 0 AND "total_pence" = "subtotal_pence" - "discount_pence"
    AND ("discount_pence" > 0) = ("discount_id" IS NOT NULL) AND ("discount_id" IS NULL) = ("discount_code" IS NULL));
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_discount_range"
  CHECK ("discount_pence" BETWEEN 0 AND "line_total_pence");
