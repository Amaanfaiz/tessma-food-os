-- CreateTable
CREATE TABLE "order_feedback" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" VARCHAR(1000) NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handled_at" TIMESTAMPTZ(3),
    "handled_by_user_id" UUID,
    "handled_note" VARCHAR(1000) NOT NULL DEFAULT '',

    CONSTRAINT "order_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_feedback_tenant_id_id_key" ON "order_feedback"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "order_feedback_tenant_id_order_id_key" ON "order_feedback"("tenant_id", "order_id");

-- AddForeignKey
ALTER TABLE "order_feedback" ADD CONSTRAINT "order_feedback_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_feedback" ADD CONSTRAINT "order_feedback_tenant_id_order_id_fkey" FOREIGN KEY ("tenant_id", "order_id") REFERENCES "orders"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_feedback" ADD CONSTRAINT "order_feedback_tenant_id_handled_by_user_id_fkey" FOREIGN KEY ("tenant_id", "handled_by_user_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: rules the application also checks (ADR 0013).
ALTER TABLE "order_feedback" ADD CONSTRAINT "order_feedback_rating_range" CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "order_feedback" ADD CONSTRAINT "order_feedback_handled_by_someone"
  CHECK (("handled_at" IS NULL) = ("handled_by_user_id" IS NULL));
