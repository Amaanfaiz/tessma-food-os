-- CreateTable
CREATE TABLE "special_days" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "opens_minute" INTEGER,
    "closes_minute" INTEGER,

    CONSTRAINT "special_days_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "special_days_tenant_id_id_key" ON "special_days"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "special_days_tenant_id_location_id_date_key" ON "special_days"("tenant_id", "location_id", "date");

-- AddForeignKey
ALTER TABLE "special_days" ADD CONSTRAINT "special_days_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "special_days" ADD CONSTRAINT "special_days_tenant_id_location_id_fkey" FOREIGN KEY ("tenant_id", "location_id") REFERENCES "locations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Added by hand: both times or neither (closed all day), and closing after opening.
ALTER TABLE "special_days" ADD CONSTRAINT "special_days_period_valid"
  CHECK (("opens_minute" IS NULL AND "closes_minute" IS NULL)
    OR ("opens_minute" IS NOT NULL AND "closes_minute" IS NOT NULL AND "opens_minute" >= 0 AND "opens_minute" < "closes_minute" AND "closes_minute" <= 1440));
