-- CreateEnum
CREATE TYPE "RefundChannel" AS ENUM ('MIDTRANS_DIRECT', 'MIDTRANS_STANDARD', 'MANUAL');

-- AlterEnum: migrate RefundStatus safely from MENUNGGU/SELESAI/DITOLAK
CREATE TYPE "RefundStatus_new" AS ENUM (
  'DIMINTA',
  'MENGIRIM',
  'DITERIMA',
  'TERKONFIRMASI',
  'GAGAL',
  'TIDAK_PASTI',
  'PARTIAL_REVIEW'
);

ALTER TABLE "refunds" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "refunds"
  ALTER COLUMN "status" TYPE "RefundStatus_new"
  USING (
    CASE "status"::text
      WHEN 'MENUNGGU' THEN 'DIMINTA'
      WHEN 'SELESAI' THEN 'TERKONFIRMASI'
      WHEN 'DITOLAK' THEN 'GAGAL'
      ELSE 'DIMINTA'
    END
  )::"RefundStatus_new";

ALTER TYPE "RefundStatus" RENAME TO "RefundStatus_old";
ALTER TYPE "RefundStatus_new" RENAME TO "RefundStatus";
DROP TYPE "RefundStatus_old";
ALTER TABLE "refunds" ALTER COLUMN "status" SET DEFAULT 'DIMINTA';

-- AlterTable payments
ALTER TABLE "payments"
  ADD COLUMN "acquirer" VARCHAR(32),
  ADD COLUMN "settlement_time" TIMESTAMP(3);

-- AlterTable refunds
ALTER TABLE "refunds"
  ADD COLUMN "refund_key" VARCHAR(64),
  ADD COLUMN "channel" "RefundChannel",
  ADD COLUMN "midtrans_status_code" VARCHAR(16),
  ADD COLUMN "midtrans_message" VARCHAR(255),
  ADD COLUMN "chargeback_id" VARCHAR(64),
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "first_attempt_at" TIMESTAMP(3),
  ADD COLUMN "bank_confirmed_at" TIMESTAMP(3),
  ADD COLUMN "manual_reference" VARCHAR(128),
  ADD COLUMN "key_history_json" JSONB,
  ADD COLUMN "needs_review" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "refunds_refund_key_key" ON "refunds"("refund_key");
