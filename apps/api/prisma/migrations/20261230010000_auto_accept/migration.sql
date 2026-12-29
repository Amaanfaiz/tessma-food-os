-- New orders are accepted without a tap while this is on (ADR 0032). Off: nothing changes for the kitchens that exist.
ALTER TABLE "locations" ADD COLUMN "auto_accept" BOOLEAN NOT NULL DEFAULT false;
