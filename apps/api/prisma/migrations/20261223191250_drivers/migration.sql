-- CreateEnum
CREATE TYPE "delivery_problem" AS ENUM ('nobody_home', 'wrong_address', 'refused', 'other');

-- AlterEnum
ALTER TYPE "staff_role" ADD VALUE 'driver';

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "delivery_problem" "delivery_problem",
ADD COLUMN     "driver_id" UUID;

-- CreateIndex
CREATE INDEX "orders_tenant_id_driver_id_status_idx" ON "orders"("tenant_id", "driver_id", "status");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_tenant_id_driver_id_fkey" FOREIGN KEY ("tenant_id", "driver_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: rules the application also checks (ADR 0020).
-- Only a delivery has a driver, and an order back in the kitchen has none.
ALTER TABLE "orders" ADD CONSTRAINT "orders_driver_has_it" CHECK (
  "driver_id" IS NULL OR ("fulfilment" = 'delivery' AND "status"::text IN ('out_for_delivery', 'completed', 'cancelled'))
);
ALTER TABLE "orders" ADD CONSTRAINT "orders_problem_is_delivery" CHECK ("delivery_problem" IS NULL OR "fulfilment" = 'delivery');
