-- CreateTable
CREATE TABLE "merchant_voucher_caches" (
    "merchant_id" VARCHAR(32) NOT NULL,
    "account_id" VARCHAR(64),
    "voucher_id" VARCHAR(64),
    "voucher_name" VARCHAR(191),
    "usable" BOOLEAN NOT NULL DEFAULT false,
    "discount_type" VARCHAR(16),
    "discount_value" INTEGER,
    "max_discount_idr" INTEGER,
    "min_order_idr" INTEGER,
    "valid_until" TIMESTAMP(3),
    "source" VARCHAR(24) NOT NULL DEFAULT 'none',
    "use_voucher_pricing" BOOLEAN NOT NULL DEFAULT true,
    "admin_discount_type" VARCHAR(16),
    "admin_discount_value" INTEGER,
    "admin_max_discount_idr" INTEGER,
    "admin_min_order_idr" INTEGER,
    "fetched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "last_error" VARCHAR(255),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "merchant_voucher_caches_pkey" PRIMARY KEY ("merchant_id")
);
