-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "table_bill_id" UUID;

-- CreateTable
CREATE TABLE "dining_tables" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "label" VARCHAR(10) NOT NULL,
    "seats" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dining_tables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "table_bills" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "table_id" UUID NOT NULL,
    "opened_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(3),
    "closed_by_id" UUID,
    "paid_by" VARCHAR(10),

    CONSTRAINT "table_bills_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dining_tables_tenant_id_id_key" ON "dining_tables"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "dining_tables_tenant_id_location_id_label_key" ON "dining_tables"("tenant_id", "location_id", "label");

-- CreateIndex
CREATE INDEX "table_bills_tenant_id_table_id_idx" ON "table_bills"("tenant_id", "table_id");

-- CreateIndex
CREATE UNIQUE INDEX "table_bills_tenant_id_id_key" ON "table_bills"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "orders_tenant_id_table_bill_id_idx" ON "orders"("tenant_id", "table_bill_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_tenant_id_table_bill_id_fkey" FOREIGN KEY ("tenant_id", "table_bill_id") REFERENCES "table_bills"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dining_tables" ADD CONSTRAINT "dining_tables_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dining_tables" ADD CONSTRAINT "dining_tables_tenant_id_location_id_fkey" FOREIGN KEY ("tenant_id", "location_id") REFERENCES "locations"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_bills" ADD CONSTRAINT "table_bills_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_bills" ADD CONSTRAINT "table_bills_tenant_id_table_id_fkey" FOREIGN KEY ("tenant_id", "table_id") REFERENCES "dining_tables"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_bills" ADD CONSTRAINT "table_bills_tenant_id_closed_by_id_fkey" FOREIGN KEY ("tenant_id", "closed_by_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written rules (ADR 0028)
ALTER TABLE "dining_tables" ADD CONSTRAINT "dining_tables_values" CHECK ("seats" BETWEEN 1 AND 100 AND btrim("label") <> '');
-- Closed by someone, and only then paid.
ALTER TABLE "table_bills" ADD CONSTRAINT "table_bills_closed_by_someone" CHECK (("closed_at" IS NULL) = ("closed_by_id" IS NULL) AND ("paid_by" IS NULL OR ("closed_at" IS NOT NULL AND "paid_by" IN ('cash', 'card'))));
-- Two waiters can't start two bills for the same guests.
CREATE UNIQUE INDEX "table_bills_one_open" ON "table_bills"("tenant_id", "table_id") WHERE "closed_at" IS NULL;
-- Only an order that is eaten at a table can be on its bill.
ALTER TABLE "orders" ADD CONSTRAINT "orders_bill_is_table" CHECK ("table_bill_id" IS NULL OR ("channel" = 'counter' AND "table_label" IS NOT NULL));
