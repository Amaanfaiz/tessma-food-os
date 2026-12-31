-- Money that was only held can be let go of, too. On its own: a new enum value can't be used in the migration that adds it.
ALTER TABLE "payments" DROP CONSTRAINT "payments_refund_of_a_paid_payment";
ALTER TABLE "payments" ADD CONSTRAINT "payments_refund_of_a_paid_payment"
  CHECK (("refunded_at" IS NULL) = ("refund_reference" IS NULL) AND ("refunded_at" IS NULL OR "status" IN ('succeeded', 'authorized')));
