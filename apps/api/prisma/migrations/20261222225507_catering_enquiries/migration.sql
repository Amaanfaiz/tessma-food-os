-- CreateEnum
CREATE TYPE "catering_event_type" AS ENUM ('private_party', 'wedding', 'corporate', 'office_lunch', 'community', 'other');

-- CreateEnum
CREATE TYPE "catering_status" AS ENUM ('new', 'contacted', 'won', 'lost');

-- CreateTable
CREATE TABLE "catering_enquiries" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "status" "catering_status" NOT NULL DEFAULT 'new',
    "event_type" "catering_event_type" NOT NULL,
    "event_date" DATE NOT NULL,
    "guests" INTEGER NOT NULL,
    "venue" VARCHAR(200) NOT NULL,
    "budget_pence" INTEGER,
    "dietary_needs" VARCHAR(500) NOT NULL DEFAULT '',
    "message" VARCHAR(1000) NOT NULL DEFAULT '',
    "customer_name" VARCHAR(80) NOT NULL,
    "customer_phone" VARCHAR(20) NOT NULL,
    "customer_email" VARCHAR(254) NOT NULL,
    "idempotency_key" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catering_enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catering_enquiry_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "enquiry_id" UUID NOT NULL,
    "status" "catering_status" NOT NULL,
    "note" VARCHAR(1000) NOT NULL DEFAULT '',
    "actor_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catering_enquiry_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "catering_enquiries_tenant_id_status_event_date_idx" ON "catering_enquiries"("tenant_id", "status", "event_date");

-- CreateIndex
CREATE UNIQUE INDEX "catering_enquiries_tenant_id_id_key" ON "catering_enquiries"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "catering_enquiries_tenant_id_idempotency_key_key" ON "catering_enquiries"("tenant_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "catering_enquiry_events_tenant_id_enquiry_id_idx" ON "catering_enquiry_events"("tenant_id", "enquiry_id");

-- AddForeignKey
ALTER TABLE "catering_enquiries" ADD CONSTRAINT "catering_enquiries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catering_enquiry_events" ADD CONSTRAINT "catering_enquiry_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catering_enquiry_events" ADD CONSTRAINT "catering_enquiry_events_tenant_id_enquiry_id_fkey" FOREIGN KEY ("tenant_id", "enquiry_id") REFERENCES "catering_enquiries"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catering_enquiry_events" ADD CONSTRAINT "catering_enquiry_events_tenant_id_actor_user_id_fkey" FOREIGN KEY ("tenant_id", "actor_user_id") REFERENCES "staff_users"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Added by hand: sensible numbers, whatever wrote them.
ALTER TABLE "catering_enquiries" ADD CONSTRAINT "catering_enquiries_guests_positive" CHECK ("guests" > 0);
ALTER TABLE "catering_enquiries" ADD CONSTRAINT "catering_enquiries_budget_positive" CHECK ("budget_pence" > 0);
