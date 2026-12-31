-- What differs per kitchen (ADR 0044): a dish that is sold out there, and its own price.
CREATE TYPE "kitchen_price_status" AS ENUM ('pending', 'approved', 'declined', 'withdrawn');

CREATE TABLE "kitchen_sold_out" (
    "tenant_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "since" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "kitchen_sold_out_pkey" PRIMARY KEY ("location_id","product_id")
);
CREATE INDEX "kitchen_sold_out_tenant_id_product_id_idx" ON "kitchen_sold_out"("tenant_id", "product_id");
ALTER TABLE "kitchen_sold_out" ADD CONSTRAINT "kitchen_sold_out_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kitchen_sold_out" ADD CONSTRAINT "kitchen_sold_out_tenant_id_location_id_fkey" FOREIGN KEY ("tenant_id", "location_id") REFERENCES "locations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "kitchen_sold_out" ADD CONSTRAINT "kitchen_sold_out_tenant_id_product_id_fkey" FOREIGN KEY ("tenant_id", "product_id") REFERENCES "products"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "kitchen_prices" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "price_pence" INTEGER,
    "status" "kitchen_price_status" NOT NULL DEFAULT 'pending',
    "starts_on" DATE,
    "asked_by_user_id" UUID NOT NULL,
    "asked_at" TIMESTAMPTZ(3) NOT NULL,
    "decided_by_user_id" UUID,
    "decided_at" TIMESTAMPTZ(3),

    CONSTRAINT "kitchen_prices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "kitchen_prices_tenant_id_id_key" ON "kitchen_prices"("tenant_id", "id");
CREATE INDEX "kitchen_prices_tenant_id_location_id_product_id_idx" ON "kitchen_prices"("tenant_id", "location_id", "product_id");
CREATE INDEX "kitchen_prices_tenant_id_status_idx" ON "kitchen_prices"("tenant_id", "status");
ALTER TABLE "kitchen_prices" ADD CONSTRAINT "kitchen_prices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kitchen_prices" ADD CONSTRAINT "kitchen_prices_tenant_id_location_id_fkey" FOREIGN KEY ("tenant_id", "location_id") REFERENCES "locations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "kitchen_prices" ADD CONSTRAINT "kitchen_prices_tenant_id_product_id_fkey" FOREIGN KEY ("tenant_id", "product_id") REFERENCES "products"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "kitchen_prices" ADD CONSTRAINT "kitchen_prices_tenant_id_asked_by_user_id_fkey" FOREIGN KEY ("tenant_id", "asked_by_user_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kitchen_prices" ADD CONSTRAINT "kitchen_prices_tenant_id_decided_by_user_id_fkey" FOREIGN KEY ("tenant_id", "decided_by_user_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- By hand: money rules, a price that counts was decided by someone and has a first day, and one open question per dish and kitchen.
ALTER TABLE "kitchen_prices"
  ADD CONSTRAINT "kitchen_prices_price_valid" CHECK ("price_pence" IS NULL OR "price_pence" BETWEEN 0 AND 100000),
  ADD CONSTRAINT "kitchen_prices_starts_when_approved" CHECK (("status" = 'approved') = ("starts_on" IS NOT NULL)),
  ADD CONSTRAINT "kitchen_prices_decided" CHECK (("status" IN ('approved', 'declined')) = ("decided_at" IS NOT NULL) AND ("decided_at" IS NULL) = ("decided_by_user_id" IS NULL));
CREATE UNIQUE INDEX "kitchen_prices_one_pending" ON "kitchen_prices"("tenant_id", "location_id", "product_id") WHERE "status" = 'pending';
