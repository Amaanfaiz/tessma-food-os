-- AlterTable
ALTER TABLE "staff_users" ADD COLUMN     "must_change_password" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "staff_locations" (
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,

    CONSTRAINT "staff_locations_pkey" PRIMARY KEY ("tenant_id","user_id","location_id")
);

-- CreateIndex
CREATE INDEX "staff_locations_tenant_id_location_id_idx" ON "staff_locations"("tenant_id", "location_id");

-- AddForeignKey
ALTER TABLE "staff_locations" ADD CONSTRAINT "staff_locations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_locations" ADD CONSTRAINT "staff_locations_tenant_id_user_id_fkey" FOREIGN KEY ("tenant_id", "user_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_locations" ADD CONSTRAINT "staff_locations_tenant_id_location_id_fkey" FOREIGN KEY ("tenant_id", "location_id") REFERENCES "locations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Added by hand: until now kitchen staff could open every kitchen of their business. Keep that for
-- the accounts that exist; admins narrow it down on the staff screen.
INSERT INTO "staff_locations" ("tenant_id", "user_id", "location_id")
SELECT u."tenant_id", u."id", l."id"
FROM "staff_users" u JOIN "locations" l ON l."tenant_id" = u."tenant_id"
WHERE u."role" = 'kitchen';
