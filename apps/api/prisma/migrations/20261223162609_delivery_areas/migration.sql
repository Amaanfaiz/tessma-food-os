-- AlterTable
ALTER TABLE "locations" ADD COLUMN     "delivery_paused" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "delivery_areas" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "fee_pence" INTEGER NOT NULL,
    "min_order_pence" INTEGER NOT NULL,
    "min_minutes" INTEGER NOT NULL,
    "max_minutes" INTEGER NOT NULL,

    CONSTRAINT "delivery_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_postcodes" (
    "tenant_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "code" VARCHAR(6) NOT NULL,
    "area_id" UUID NOT NULL,

    CONSTRAINT "delivery_postcodes_pkey" PRIMARY KEY ("tenant_id","location_id","code")
);

-- CreateIndex
CREATE UNIQUE INDEX "delivery_areas_tenant_id_id_key" ON "delivery_areas"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_areas_tenant_id_location_id_id_key" ON "delivery_areas"("tenant_id", "location_id", "id");

-- CreateIndex
CREATE INDEX "delivery_postcodes_tenant_id_location_id_area_id_idx" ON "delivery_postcodes"("tenant_id", "location_id", "area_id");

-- AddForeignKey
ALTER TABLE "delivery_areas" ADD CONSTRAINT "delivery_areas_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_areas" ADD CONSTRAINT "delivery_areas_tenant_id_location_id_fkey" FOREIGN KEY ("tenant_id", "location_id") REFERENCES "locations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_postcodes" ADD CONSTRAINT "delivery_postcodes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_postcodes" ADD CONSTRAINT "delivery_postcodes_tenant_id_location_id_area_id_fkey" FOREIGN KEY ("tenant_id", "location_id", "area_id") REFERENCES "delivery_areas"("tenant_id", "location_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written: rules the application also checks (ADR 0018).
ALTER TABLE "delivery_areas" ADD CONSTRAINT "delivery_areas_ranges" CHECK (
  "fee_pence" BETWEEN 0 AND 5000 AND "min_order_pence" BETWEEN 0 AND 50000
  AND "min_minutes" BETWEEN 5 AND 240 AND "max_minutes" BETWEEN "min_minutes" AND 240
);
ALTER TABLE "delivery_postcodes" ADD CONSTRAINT "delivery_postcodes_code_format" CHECK ("code" ~ '^[A-Z]{1,2}[0-9][A-Z0-9]?( [0-9])?$');
