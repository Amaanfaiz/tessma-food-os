-- CreateEnum
CREATE TYPE "offer_channel" AS ENUM ('email', 'sms');

-- CreateEnum
CREATE TYPE "consent_source" AS ENUM ('sign_up', 'account', 'staff');

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "offers_email" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "offers_sms" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "offer_consents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "channel" "offer_channel" NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "wording" VARCHAR(400) NOT NULL,
    "source" "consent_source" NOT NULL,
    "actor_user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offer_consents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "offer_consents_tenant_id_customer_id_idx" ON "offer_consents"("tenant_id", "customer_id");

-- AddForeignKey
ALTER TABLE "offer_consents" ADD CONSTRAINT "offer_consents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_consents" ADD CONSTRAINT "offer_consents_tenant_id_customer_id_fkey" FOREIGN KEY ("tenant_id", "customer_id") REFERENCES "customers"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_consents" ADD CONSTRAINT "offer_consents_tenant_id_actor_user_id_fkey" FOREIGN KEY ("tenant_id", "actor_user_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: staff can only turn it off, and it is known who did (ADR 0023).
ALTER TABLE "offer_consents" ADD CONSTRAINT "offer_consents_staff_only_stop" CHECK (("source" = 'staff') = ("actor_user_id" IS NOT NULL) AND ("source" <> 'staff' OR NOT "granted"));
