-- CreateEnum
CREATE TYPE "cancel_reason" AS ENUM ('sold_out', 'too_busy', 'kitchen_closed', 'customer_asked', 'other');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "cancel_reason" "cancel_reason";

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "refund_reference" VARCHAR(255),
ADD COLUMN     "refunded_at" TIMESTAMPTZ(3);

-- Hand-written: rules the application also checks (ADR 0017).
ALTER TABLE "orders" ADD CONSTRAINT "orders_cancel_reason_only_when_cancelled" CHECK ("cancel_reason" IS NULL OR "status" = 'cancelled');
ALTER TABLE "payments" ADD CONSTRAINT "payments_refund_of_a_paid_payment"
  CHECK (("refunded_at" IS NULL) = ("refund_reference" IS NULL) AND ("refunded_at" IS NULL OR "status" = 'succeeded'));
