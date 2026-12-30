-- What the kitchen writes to the customer of an online order (ADR 0033).
CREATE TABLE "kitchen_messages" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "text" VARCHAR(300) NOT NULL,
    "key" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kitchen_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "kitchen_messages_not_empty" CHECK (btrim("text") <> '')
);
CREATE UNIQUE INDEX "kitchen_messages_tenant_id_id_key" ON "kitchen_messages"("tenant_id", "id");
CREATE UNIQUE INDEX "kitchen_messages_tenant_id_order_id_key_key" ON "kitchen_messages"("tenant_id", "order_id", "key");
ALTER TABLE "kitchen_messages" ADD CONSTRAINT "kitchen_messages_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kitchen_messages" ADD CONSTRAINT "kitchen_messages_tenant_id_order_id_fkey" FOREIGN KEY ("tenant_id", "order_id") REFERENCES "orders"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "kitchen_messages" ADD CONSTRAINT "kitchen_messages_tenant_id_actor_user_id_fkey" FOREIGN KEY ("tenant_id", "actor_user_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
