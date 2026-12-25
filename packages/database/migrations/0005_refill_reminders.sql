CREATE TABLE IF NOT EXISTS `push_subscriptions` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `endpoint_hash` varchar(64) NOT NULL,
  `endpoint` varchar(1000) NOT NULL,
  `p256dh` varchar(160) NOT NULL,
  `auth` varchar(80) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `push_endpoint_uq` (`endpoint_hash`),
  KEY `push_user_idx` (`user_id`),
  CONSTRAINT `push_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `refill_subscriptions` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `active` boolean NOT NULL DEFAULT true,
  `cycle_days` int,
  `reminded_for` date,
  `reminded_stage` int NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  `updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `refill_user_product_uq` (`user_id`, `product_id`),
  KEY `refill_active_idx` (`active`, `user_id`),
  CONSTRAINT `refill_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `refill_product_fk` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `refill_preferences` (
  `user_id` bigint unsigned NOT NULL,
  `sms` boolean NOT NULL DEFAULT true,
  `email` boolean NOT NULL DEFAULT false,
  `whatsapp` boolean NOT NULL DEFAULT false,
  `push` boolean NOT NULL DEFAULT true,
  `discount_pct` decimal(5,2) NOT NULL DEFAULT '0.00',
  `invited_at` datetime,
  `updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `refill_pref_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
