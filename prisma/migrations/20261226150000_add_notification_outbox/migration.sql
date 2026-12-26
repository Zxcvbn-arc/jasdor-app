-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('telegram', 'whatsapp');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SKIPPED');

-- CreateTable
CREATE TABLE "notification_outbox" (
    "id" BIGSERIAL NOT NULL,
    "order_id" BIGINT,
    "channel" "NotificationChannel" NOT NULL,
    "event_type" VARCHAR(64) NOT NULL,
    "recipient" VARCHAR(128) NOT NULL,
    "message_text" TEXT NOT NULL,
    "dedupe_key" VARCHAR(128) NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "last_error" VARCHAR(255),
    "provider_id" VARCHAR(128),
    "next_retry_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "notification_outbox_dedupe_key_key" ON "notification_outbox"("dedupe_key");

-- CreateIndex
CREATE INDEX "notification_outbox_status_next_retry_at_idx" ON "notification_outbox"("status", "next_retry_at");

-- CreateIndex
CREATE INDEX "notification_outbox_order_id_created_at_idx" ON "notification_outbox"("order_id", "created_at");

-- AddForeignKey
ALTER TABLE "notification_outbox" ADD CONSTRAINT "notification_outbox_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
