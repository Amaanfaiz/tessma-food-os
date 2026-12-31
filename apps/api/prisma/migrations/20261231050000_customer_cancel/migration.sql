-- For customers who want to cancel once the kitchen has accepted their order (ADR 0041).
ALTER TABLE "locations" ADD COLUMN "phone" VARCHAR(20);

CREATE TABLE "cancel_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "reason" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "declined_at" TIMESTAMPTZ(3),
    "declined_by_id" UUID,

    CONSTRAINT "cancel_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cancel_requests_not_empty" CHECK (btrim("reason") <> ''),
    CONSTRAINT "cancel_requests_declined_by_someone" CHECK (("declined_at" IS NULL) = ("declined_by_id" IS NULL))
);
CREATE UNIQUE INDEX "cancel_requests_tenant_id_id_key" ON "cancel_requests"("tenant_id", "id");
-- One for each order.
CREATE UNIQUE INDEX "cancel_requests_tenant_id_order_id_key" ON "cancel_requests"("tenant_id", "order_id");
ALTER TABLE "cancel_requests" ADD CONSTRAINT "cancel_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cancel_requests" ADD CONSTRAINT "cancel_requests_tenant_id_order_id_fkey" FOREIGN KEY ("tenant_id", "order_id") REFERENCES "orders"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cancel_requests" ADD CONSTRAINT "cancel_requests_tenant_id_declined_by_id_fkey" FOREIGN KEY ("tenant_id", "declined_by_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
