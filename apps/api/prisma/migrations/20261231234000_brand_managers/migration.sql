-- Looks after one brand in one kitchen (ADR 0045). The kitchen: staff_locations, like the other roles.
ALTER TYPE "staff_role" ADD VALUE 'brand_manager' AFTER 'manager';

ALTER TABLE "staff_users" ADD COLUMN "brand_id" UUID;
CREATE INDEX "staff_users_tenant_id_brand_id_idx" ON "staff_users"("tenant_id", "brand_id");
ALTER TABLE "staff_users" ADD CONSTRAINT "staff_users_tenant_id_brand_id_fkey" FOREIGN KEY ("tenant_id", "brand_id") REFERENCES "brands"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- By hand: this role has a brand, and no other role does. As text, because a new enum value can't be used in the same transaction.
ALTER TABLE "staff_users" ADD CONSTRAINT "staff_users_brand_fits_role" CHECK (("role"::text = 'brand_manager') = ("brand_id" IS NOT NULL));
