-- A card payment is held when the order is placed, and taken once the kitchen accepts (ADR 0040).
ALTER TYPE "payment_status" ADD VALUE 'authorized' AFTER 'pending';
-- The payment company's messages name its own reference.
CREATE INDEX "payments_provider_reference_idx" ON "payments"("provider_reference");
