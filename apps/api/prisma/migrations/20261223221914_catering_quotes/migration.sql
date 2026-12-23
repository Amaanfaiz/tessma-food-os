-- CreateEnum
CREATE TYPE "catering_item_kind" AS ENUM ('package', 'per_guest', 'fixed');

-- CreateEnum
CREATE TYPE "quote_answer" AS ENUM ('accepted', 'declined');

-- AlterTable
ALTER TABLE "catering_enquiry_events" ALTER COLUMN "actor_user_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "catering_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "kind" "catering_item_kind" NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(300) NOT NULL DEFAULT '',
    "price_pence" INTEGER NOT NULL,
    "min_guests" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catering_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catering_settings" (
    "tenant_id" UUID NOT NULL,
    "deposit_percent" INTEGER NOT NULL,
    "valid_days" INTEGER NOT NULL,
    "vat_rate_bps" INTEGER NOT NULL,

    CONSTRAINT "catering_settings_pkey" PRIMARY KEY ("tenant_id")
);

-- CreateTable
CREATE TABLE "catering_quotes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "enquiry_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "token" VARCHAR(43) NOT NULL,
    "guests" INTEGER NOT NULL,
    "lines" JSONB NOT NULL,
    "total_pence" INTEGER NOT NULL,
    "vat_rate_bps" INTEGER NOT NULL,
    "vat_pence" INTEGER NOT NULL,
    "deposit_percent" INTEGER NOT NULL,
    "deposit_pence" INTEGER NOT NULL,
    "message" VARCHAR(500) NOT NULL DEFAULT '',
    "valid_until" DATE NOT NULL,
    "answer" "quote_answer",
    "answered_at" TIMESTAMPTZ(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catering_quotes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "catering_items_tenant_id_id_key" ON "catering_items"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "catering_items_tenant_id_name_key" ON "catering_items"("tenant_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "catering_quotes_token_key" ON "catering_quotes"("token");

-- CreateIndex
CREATE UNIQUE INDEX "catering_quotes_tenant_id_enquiry_id_version_key" ON "catering_quotes"("tenant_id", "enquiry_id", "version");

-- AddForeignKey
ALTER TABLE "catering_items" ADD CONSTRAINT "catering_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catering_settings" ADD CONSTRAINT "catering_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catering_quotes" ADD CONSTRAINT "catering_quotes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catering_quotes" ADD CONSTRAINT "catering_quotes_tenant_id_enquiry_id_fkey" FOREIGN KEY ("tenant_id", "enquiry_id") REFERENCES "catering_enquiries"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catering_quotes" ADD CONSTRAINT "catering_quotes_tenant_id_created_by_id_fkey" FOREIGN KEY ("tenant_id", "created_by_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written (ADR 0024).
ALTER TABLE "catering_items" ADD CONSTRAINT "catering_items_values" CHECK ("price_pence" > 0 AND "min_guests" > 0);
ALTER TABLE "catering_settings" ADD CONSTRAINT "catering_settings_values" CHECK ("deposit_percent" BETWEEN 0 AND 100 AND "valid_days" > 0 AND "vat_rate_bps" BETWEEN 0 AND 10000);
ALTER TABLE "catering_quotes" ADD CONSTRAINT "catering_quotes_values" CHECK (
  "version" > 0 AND "guests" > 0 AND "total_pence" > 0 AND "vat_pence" BETWEEN 0 AND "total_pence" AND "deposit_pence" BETWEEN 0 AND "total_pence"
  AND ("answer" IS NULL) = ("answered_at" IS NULL)
);
-- One accepted quote per enquiry, whatever happens.
CREATE UNIQUE INDEX "catering_quotes_one_accepted" ON "catering_quotes" ("tenant_id", "enquiry_id") WHERE "answer" = 'accepted';
