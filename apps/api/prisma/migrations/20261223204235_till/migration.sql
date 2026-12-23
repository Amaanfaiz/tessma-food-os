-- CreateEnum
CREATE TYPE "order_channel" AS ENUM ('online', 'counter', 'phone');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "channel" "order_channel" NOT NULL DEFAULT 'online',
ADD COLUMN     "table_label" VARCHAR(10),
ALTER COLUMN "customer_name" DROP NOT NULL,
ALTER COLUMN "customer_phone" DROP NOT NULL;

-- Hand-written: rules the application also checks (ADR 0022).
-- We can always reach a customer who isn't standing at the counter.
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_known" CHECK ("channel" = 'counter' OR ("customer_name" IS NOT NULL AND "customer_phone" IS NOT NULL));
ALTER TABLE "orders" ADD CONSTRAINT "orders_table_at_counter" CHECK (
  "table_label" IS NULL OR ("channel" = 'counter' AND "fulfilment" = 'collection' AND btrim("table_label") <> ''));
