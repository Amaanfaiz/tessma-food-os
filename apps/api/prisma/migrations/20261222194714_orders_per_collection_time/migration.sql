-- AlterTable
ALTER TABLE "locations" ADD COLUMN     "collection_max_orders" INTEGER;

-- CreateIndex
CREATE INDEX "orders_tenant_id_location_id_collection_at_idx" ON "orders"("tenant_id", "location_id", "collection_at");

-- Added by hand: null = no limit, otherwise at least one order.
ALTER TABLE "locations" ADD CONSTRAINT "locations_collection_max_orders_range" CHECK ("collection_max_orders" BETWEEN 1 AND 500);
