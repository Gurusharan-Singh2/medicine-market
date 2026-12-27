CREATE TABLE IF NOT EXISTS `device_push_tokens` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `user_id` bigint unsigned,
  `token_hash` varchar(64) NOT NULL,
  `token` varchar(512) NOT NULL,
  `platform` enum('android','ios') NOT NULL DEFAULT 'android',
  `created_at` timestamp NOT NULL DEFAULT (now()),
  `updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `device_token_uq` (`token_hash`),
  KEY `device_user_idx` (`user_id`),
  CONSTRAINT `device_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
);
