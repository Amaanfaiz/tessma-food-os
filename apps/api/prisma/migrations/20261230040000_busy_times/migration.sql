-- How long an order takes follows how busy the kitchen is, and staff can add time (ADR 0036).
ALTER TABLE "locations" ADD COLUMN "busy_orders" INTEGER,
                        ADD COLUMN "busy_minutes" INTEGER,
                        ADD COLUMN "extra_minutes" INTEGER NOT NULL DEFAULT 0,
                        ADD COLUMN "extra_minutes_until" TIMESTAMPTZ(3);
ALTER TABLE "locations" ADD CONSTRAINT "locations_busy_rule" CHECK (("busy_orders" IS NULL AND "busy_minutes" IS NULL) OR ("busy_orders" > 0 AND "busy_minutes" > 0));
ALTER TABLE "locations" ADD CONSTRAINT "locations_extra_minutes_range" CHECK ("extra_minutes" BETWEEN 0 AND 60);
-- What the customer was told first, once staff have given the order another time.
ALTER TABLE "orders" ADD COLUMN "promised_at" TIMESTAMPTZ(3);
