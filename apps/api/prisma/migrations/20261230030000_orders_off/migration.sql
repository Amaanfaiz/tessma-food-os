-- A kitchen can stop new online orders, for a while or until someone switches them on again (ADR 0035).
ALTER TABLE "locations" ADD COLUMN "orders_off" BOOLEAN NOT NULL DEFAULT false,
                        ADD COLUMN "orders_off_until" TIMESTAMPTZ(3);
ALTER TABLE "locations" ADD CONSTRAINT "locations_orders_off_until_only_when_off" CHECK ("orders_off" OR "orders_off_until" IS NULL);
