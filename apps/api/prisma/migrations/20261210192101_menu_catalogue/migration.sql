/*
  Warnings:

  - You are about to drop the column `vat_rate_bps` on the `products` table. All the data in the column will be lost.
  - Added the required column `tax_rate_id`: safe because no products existed before Day 5.

*/
-- AlterTable
ALTER TABLE "modifier_groups" ADD COLUMN     "sort_order" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "products" DROP COLUMN "vat_rate_bps",
ADD COLUMN     "tax_rate_id" UUID NOT NULL;

-- CreateTable
CREATE TABLE "tax_rates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "rate_bps" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tax_rates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tax_rates_tenant_id_id_key" ON "tax_rates"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "tax_rates_tenant_id_name_key" ON "tax_rates"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "modifier_groups_tenant_id_brand_id_idx" ON "modifier_groups"("tenant_id", "brand_id");

-- CreateIndex
CREATE INDEX "modifiers_tenant_id_group_id_idx" ON "modifiers"("tenant_id", "group_id");

-- AddForeignKey
ALTER TABLE "tax_rates" ADD CONSTRAINT "tax_rates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_tenant_id_tax_rate_id_fkey" FOREIGN KEY ("tenant_id", "tax_rate_id") REFERENCES "tax_rates"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Business rules the database enforces too (Prisma can't express CHECK constraints; added by hand).
ALTER TABLE "tax_rates" ADD CONSTRAINT "tax_rates_rate_bps_range" CHECK ("rate_bps" BETWEEN 0 AND 10000);
ALTER TABLE "products" ADD CONSTRAINT "products_price_pence_not_negative" CHECK ("price_pence" >= 0);
ALTER TABLE "modifiers" ADD CONSTRAINT "modifiers_price_delta_not_negative" CHECK ("price_delta_pence" >= 0);
ALTER TABLE "modifier_groups" ADD CONSTRAINT "modifier_groups_selection_range"
  CHECK ("min_select" >= 0 AND "max_select" >= 1 AND "min_select" <= "max_select");
