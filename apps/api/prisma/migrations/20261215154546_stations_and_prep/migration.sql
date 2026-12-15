-- CreateEnum
CREATE TYPE "prep_status" AS ENUM ('waiting', 'preparing', 'ready');

-- AlterTable
ALTER TABLE "order_lines" ADD COLUMN     "prep_status" "prep_status" NOT NULL DEFAULT 'waiting',
ADD COLUMN     "station_id" UUID;

-- AlterTable
ALTER TABLE "order_status_events" ADD COLUMN     "actor_user_id" UUID;

-- CreateTable
CREATE TABLE "stations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "category_stations" (
    "tenant_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "station_id" UUID NOT NULL,

    CONSTRAINT "category_stations_pkey" PRIMARY KEY ("category_id","location_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "stations_tenant_id_id_key" ON "stations"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "stations_tenant_id_location_id_id_key" ON "stations"("tenant_id", "location_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "stations_tenant_id_location_id_name_key" ON "stations"("tenant_id", "location_id", "name");

-- CreateIndex
CREATE INDEX "category_stations_tenant_id_location_id_idx" ON "category_stations"("tenant_id", "location_id");

-- AddForeignKey
ALTER TABLE "stations" ADD CONSTRAINT "stations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stations" ADD CONSTRAINT "stations_tenant_id_location_id_fkey" FOREIGN KEY ("tenant_id", "location_id") REFERENCES "locations"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_stations" ADD CONSTRAINT "category_stations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_stations" ADD CONSTRAINT "category_stations_tenant_id_category_id_fkey" FOREIGN KEY ("tenant_id", "category_id") REFERENCES "categories"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_stations" ADD CONSTRAINT "category_stations_tenant_id_location_id_station_id_fkey" FOREIGN KEY ("tenant_id", "location_id", "station_id") REFERENCES "stations"("tenant_id", "location_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_tenant_id_station_id_fkey" FOREIGN KEY ("tenant_id", "station_id") REFERENCES "stations"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_events" ADD CONSTRAINT "order_status_events_tenant_id_actor_user_id_fkey" FOREIGN KEY ("tenant_id", "actor_user_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
