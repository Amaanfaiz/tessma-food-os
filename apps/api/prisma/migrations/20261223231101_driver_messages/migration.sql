-- CreateEnum
CREATE TYPE "message_sender" AS ENUM ('customer', 'driver');

-- CreateTable
CREATE TABLE "order_messages" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "sender" "message_sender" NOT NULL,
    "text" VARCHAR(300) NOT NULL,
    "key" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "order_messages_tenant_id_driver_id_idx" ON "order_messages"("tenant_id", "driver_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_messages_tenant_id_id_key" ON "order_messages"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "order_messages_tenant_id_order_id_key_key" ON "order_messages"("tenant_id", "order_id", "key");

-- AddForeignKey
ALTER TABLE "order_messages" ADD CONSTRAINT "order_messages_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_messages" ADD CONSTRAINT "order_messages_tenant_id_order_id_fkey" FOREIGN KEY ("tenant_id", "order_id") REFERENCES "orders"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_messages" ADD CONSTRAINT "order_messages_tenant_id_driver_id_fkey" FOREIGN KEY ("tenant_id", "driver_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: rules the application also checks (ADR 0025).
ALTER TABLE "order_messages" ADD CONSTRAINT "order_messages_not_empty" CHECK (btrim("text") <> '');
