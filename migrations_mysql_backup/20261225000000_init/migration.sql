-- Initial schema for jasdor nugraha (MySQL 8 / MariaDB 10.4+, InnoDB, utf8mb4, UTC DATETIME(3))

CREATE TABLE `admins` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(191) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `is_active` BOOLEAN NOT NULL DEFAULT true,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `admins_email_key`(`email`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `admin_sessions` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `admin_id` BIGINT NOT NULL,
  `token_hash` CHAR(64) NOT NULL,
  `csrf_secret` CHAR(64) NOT NULL,
  `ip_address` VARCHAR(45) NULL,
  `user_agent` VARCHAR(255) NULL,
  `expires_at` DATETIME(3) NOT NULL,
  `revoked_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `admin_sessions_token_hash_key`(`token_hash`),
  INDEX `admin_sessions_admin_id_revoked_at_expires_at_idx`(`admin_id`, `revoked_at`, `expires_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `admin_sessions_admin_id_fkey` FOREIGN KEY (`admin_id`) REFERENCES `admins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `customers` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `whatsapp` VARCHAR(24) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `customers_whatsapp_key`(`whatsapp`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `settings` (
  `setting_key` VARCHAR(64) NOT NULL,
  `setting_value` VARCHAR(255) NOT NULL,
  `updated_by` BIGINT NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`setting_key`),
  CONSTRAINT `settings_updated_by_fkey` FOREIGN KEY (`updated_by`) REFERENCES `admins`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `orders` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(24) NOT NULL,
  `access_token` CHAR(48) NOT NULL,
  `checkout_key` VARCHAR(64) NOT NULL,
  `idempotency_key` VARCHAR(64) NULL,
  `kopsu_order_id` VARCHAR(64) NULL,
  `customer_id` BIGINT NOT NULL,
  `merchant_id` VARCHAR(32) NOT NULL,
  `outlet_id` VARCHAR(64) NOT NULL,
  `outlet_name` VARCHAR(191) NOT NULL,
  `status` ENUM(
    'MENUNGGU_PEMBAYARAN',
    'DIBAYAR',
    'MENGIRIM_KE_KOPSU',
    'MENUNGGU_BAYAR_KOPSU',
    'DIPROSES',
    'SIAP_DIAMBIL',
    'SELESAI',
    'KEDALUWARSA',
    'GAGAL_KOPSU',
    'PERLU_REFUND',
    'DIREFUND',
    'DIBATALKAN'
  ) NOT NULL DEFAULT 'MENUNGGU_PEMBAYARAN',
  `markup_percent` INT UNSIGNED NOT NULL,
  `total_cost_idr` BIGINT NOT NULL,
  `total_sell_idr` BIGINT NOT NULL,
  `actual_cost_idr` BIGINT NULL,
  `kopsu_payload_json` JSON NULL,
  `kopsu_payment_json` JSON NULL,
  `kopsu_queue_number` VARCHAR(64) NULL,
  `kopsu_receipt_json` JSON NULL,
  `kopsu_error_code` VARCHAR(64) NULL,
  `kopsu_error_message` VARCHAR(255) NULL,
  `kopsu_bill_expires_at` DATETIME(3) NULL,
  `outlet_ack` BOOLEAN NOT NULL DEFAULT false,
  `expires_at` DATETIME(3) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `orders_code_key`(`code`),
  UNIQUE INDEX `orders_access_token_key`(`access_token`),
  UNIQUE INDEX `orders_checkout_key_key`(`checkout_key`),
  UNIQUE INDEX `orders_idempotency_key_key`(`idempotency_key`),
  UNIQUE INDEX `orders_kopsu_order_id_key`(`kopsu_order_id`),
  INDEX `orders_status_created_at_idx`(`status`, `created_at`),
  INDEX `orders_customer_id_created_at_idx`(`customer_id`, `created_at`),
  INDEX `orders_created_at_idx`(`created_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `orders_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `order_items` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT NOT NULL,
  `product_id` VARCHAR(64) NOT NULL,
  `product_name` VARCHAR(191) NOT NULL,
  `options_json` JSON NOT NULL,
  `note` VARCHAR(255) NULL,
  `qty` INT UNSIGNED NOT NULL,
  `unit_cost_idr` BIGINT NOT NULL,
  `unit_sell_idr` BIGINT NOT NULL,
  INDEX `order_items_order_id_idx`(`order_id`),
  PRIMARY KEY (`id`),
  CONSTRAINT `order_items_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `payments` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT NOT NULL,
  `provider` VARCHAR(32) NOT NULL DEFAULT 'midtrans',
  `midtrans_order_id` VARCHAR(64) NOT NULL,
  `midtrans_transaction_id` VARCHAR(64) NULL,
  `snap_token` VARCHAR(255) NULL,
  `snap_redirect_url` VARCHAR(512) NULL,
  `amount_idr` BIGINT NOT NULL,
  `gateway_fee_idr` BIGINT NOT NULL DEFAULT 0,
  `gateway_fee_is_estimate` BOOLEAN NOT NULL DEFAULT true,
  `payment_type` VARCHAR(64) NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'pending',
  `paid_at` DATETIME(3) NULL,
  `expires_at` DATETIME(3) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `payments_order_id_key`(`order_id`),
  UNIQUE INDEX `payments_midtrans_order_id_key`(`midtrans_order_id`),
  UNIQUE INDEX `payments_midtrans_transaction_id_key`(`midtrans_transaction_id`),
  INDEX `payments_status_expires_at_idx`(`status`, `expires_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `payments_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `payment_events` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `payment_id` BIGINT NULL,
  `midtrans_order_id` VARCHAR(64) NOT NULL,
  `event_hash` CHAR(64) NOT NULL,
  `transaction_status` VARCHAR(32) NOT NULL,
  `fraud_status` VARCHAR(32) NULL,
  `payload_json` JSON NOT NULL,
  `processed` BOOLEAN NOT NULL DEFAULT false,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `payment_events_event_hash_key`(`event_hash`),
  INDEX `payment_events_midtrans_order_id_created_at_idx`(`midtrans_order_id`, `created_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `payment_events_payment_id_fkey` FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `order_status_history` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT NOT NULL,
  `from_status` VARCHAR(32) NULL,
  `to_status` VARCHAR(32) NOT NULL,
  `actor_type` ENUM('system', 'customer', 'admin', 'webhook', 'cron') NOT NULL,
  `actor_id` VARCHAR(64) NULL,
  `note` VARCHAR(255) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `order_status_history_order_id_created_at_idx`(`order_id`, `created_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `order_status_history_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `refunds` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT NOT NULL,
  `amount_idr` BIGINT NOT NULL,
  `reason` VARCHAR(255) NOT NULL,
  `status` ENUM('MENUNGGU', 'SELESAI', 'DITOLAK') NOT NULL DEFAULT 'MENUNGGU',
  `proof_url_or_note` TEXT NULL,
  `processed_by` BIGINT NULL,
  `processed_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `refunds_order_id_key`(`order_id`),
  INDEX `refunds_status_created_at_idx`(`status`, `created_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `refunds_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `refunds_processed_by_fkey` FOREIGN KEY (`processed_by`) REFERENCES `admins`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `reviews` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT NOT NULL,
  `customer_id` BIGINT NOT NULL,
  `rating` TINYINT UNSIGNED NOT NULL,
  `comment` TEXT NULL,
  `is_visible` BOOLEAN NOT NULL DEFAULT true,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `reviews_order_id_key`(`order_id`),
  INDEX `reviews_is_visible_created_at_idx`(`is_visible`, `created_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `reviews_rating_check` CHECK (`rating` BETWEEN 1 AND 5),
  CONSTRAINT `reviews_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `reviews_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `audit_logs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `admin_id` BIGINT NULL,
  `action` VARCHAR(64) NOT NULL,
  `target_type` VARCHAR(64) NOT NULL,
  `target_id` VARCHAR(64) NULL,
  `meta_json` JSON NULL,
  `ip_address` VARCHAR(45) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `audit_logs_created_at_idx`(`created_at`),
  INDEX `audit_logs_admin_id_created_at_idx`(`admin_id`, `created_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `audit_logs_admin_id_fkey` FOREIGN KEY (`admin_id`) REFERENCES `admins`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Default settings (15% markup, 0.05% = 5 bps QRIS fee estimate)
INSERT INTO `settings` (`setting_key`, `setting_value`) VALUES
  ('markup_percent', '15'),
  ('qris_fee_bps', '5')
ON DUPLICATE KEY UPDATE `setting_key` = `setting_key`;
