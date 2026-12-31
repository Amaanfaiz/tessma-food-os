-- Offers to everyone who said yes, and terms on a discount code: which kitchens, which hours (ADR 0038).
ALTER TABLE "discounts" ADD COLUMN "from_minute" INTEGER,
                        ADD COLUMN "until_minute" INTEGER;
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_hours" CHECK (("from_minute" IS NULL AND "until_minute" IS NULL) OR (0 <= "from_minute" AND "from_minute" < "until_minute" AND "until_minute" < 1440));

CREATE TABLE "discount_locations" (
    "tenant_id" UUID NOT NULL,
    "discount_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    CONSTRAINT "discount_locations_pkey" PRIMARY KEY ("tenant_id", "discount_id", "location_id")
);
ALTER TABLE "discount_locations" ADD CONSTRAINT "discount_locations_tenant_id_discount_id_fkey" FOREIGN KEY ("tenant_id", "discount_id") REFERENCES "discounts"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Not cascade: without its only kitchen the code would work everywhere.
ALTER TABLE "discount_locations" ADD CONSTRAINT "discount_locations_tenant_id_location_id_fkey" FOREIGN KEY ("tenant_id", "location_id") REFERENCES "locations"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TYPE "campaign_status" AS ENUM ('draft', 'scheduled', 'done', 'stopped');
CREATE TABLE "campaigns" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "status" "campaign_status" NOT NULL DEFAULT 'draft',
    "subject" VARCHAR(80) NOT NULL,
    "text" VARCHAR(300) NOT NULL,
    "discount_id" UUID,
    "send_at" TIMESTAMPTZ(3),
    "recipients" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "campaigns_send_at" CHECK (("status" = 'draft') = ("send_at" IS NULL))
);
CREATE UNIQUE INDEX "campaigns_tenant_id_id_key" ON "campaigns"("tenant_id", "id");
-- What the timer asks for every minute.
CREATE INDEX "campaigns_status_send_at_idx" ON "campaigns"("status", "send_at");
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_tenant_id_discount_id_fkey" FOREIGN KEY ("tenant_id", "discount_id") REFERENCES "discounts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A message of a campaign: its occasion is the campaign's id, so the unique index gives everyone at most one.
ALTER TYPE "marketing_kind" ADD VALUE 'offer';
ALTER TABLE "marketing_rules" ADD CONSTRAINT "marketing_rules_automatic" CHECK ("kind"::text <> 'offer');
-- The terms of a code can name many kitchens.
ALTER TABLE "marketing_messages" ALTER COLUMN "body" TYPE TEXT;
