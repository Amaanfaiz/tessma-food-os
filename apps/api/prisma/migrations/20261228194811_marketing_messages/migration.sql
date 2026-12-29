-- CreateEnum
CREATE TYPE "marketing_kind" AS ENUM ('welcome', 'birthday', 'away');

-- CreateTable
CREATE TABLE "marketing_rules" (
    "tenant_id" UUID NOT NULL,
    "kind" "marketing_kind" NOT NULL,
    "is_active" BOOLEAN NOT NULL,
    "days" INTEGER NOT NULL,
    "subject" VARCHAR(80) NOT NULL,
    "text" VARCHAR(300) NOT NULL,
    "discount_id" UUID,

    CONSTRAINT "marketing_rules_pkey" PRIMARY KEY ("tenant_id","kind")
);

-- CreateTable
CREATE TABLE "marketing_messages" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "kind" "marketing_kind" NOT NULL,
    "channel" "offer_channel" NOT NULL,
    "occasion" VARCHAR(40) NOT NULL,
    "subject" VARCHAR(300),
    "body" VARCHAR(1000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketing_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "marketing_messages_tenant_id_customer_id_created_at_idx" ON "marketing_messages"("tenant_id", "customer_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "marketing_messages_tenant_id_id_key" ON "marketing_messages"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "marketing_messages_tenant_id_customer_id_kind_occasion_key" ON "marketing_messages"("tenant_id", "customer_id", "kind", "occasion");

-- AddForeignKey
ALTER TABLE "marketing_rules" ADD CONSTRAINT "marketing_rules_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketing_rules" ADD CONSTRAINT "marketing_rules_tenant_id_discount_id_fkey" FOREIGN KEY ("tenant_id", "discount_id") REFERENCES "discounts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketing_messages" ADD CONSTRAINT "marketing_messages_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketing_messages" ADD CONSTRAINT "marketing_messages_tenant_id_customer_id_fkey" FOREIGN KEY ("tenant_id", "customer_id") REFERENCES "customers"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written rules (ADR 0029)
ALTER TABLE "marketing_rules" ADD CONSTRAINT "marketing_rules_values" CHECK ("days" BETWEEN 0 AND 180 AND btrim("subject") <> '' AND btrim("text") <> '');
-- The words of an email have a subject, those of a text message don't.
ALTER TABLE "marketing_messages" ADD CONSTRAINT "marketing_messages_subject" CHECK (("channel" = 'email') = ("subject" IS NOT NULL));
