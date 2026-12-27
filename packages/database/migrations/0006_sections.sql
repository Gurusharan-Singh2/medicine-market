CREATE TABLE IF NOT EXISTS `sections` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `slug` varchar(40) NOT NULL,
  `name` varchar(80) NOT NULL,
  `sort_order` int NOT NULL DEFAULT 0,
  `active` boolean NOT NULL DEFAULT false,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `sections_slug_unique` (`slug`)
);--> statement-breakpoint
INSERT IGNORE INTO `sections` (`id`, `slug`, `name`, `sort_order`, `active`) VALUES (1, 'medicine', 'Medicine', 1, true), (2, 'grocery', 'Grocery', 2, false);--> statement-breakpoint
SET @q = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'categories' AND column_name = 'section_id') = 0, 'ALTER TABLE `categories` ADD COLUMN `section_id` bigint unsigned NOT NULL DEFAULT 1 AFTER `id`, ADD CONSTRAINT `categories_section_id_sections_id_fk` FOREIGN KEY (`section_id`) REFERENCES `sections` (`id`)', 'DO 0');--> statement-breakpoint
PREPARE q FROM @q;--> statement-breakpoint
EXECUTE q;--> statement-breakpoint
DEALLOCATE PREPARE q;--> statement-breakpoint
SET @q = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'products' AND column_name = 'section_id') = 0, 'ALTER TABLE `products` ADD COLUMN `section_id` bigint unsigned NOT NULL DEFAULT 1 AFTER `id`, ADD CONSTRAINT `products_section_id_sections_id_fk` FOREIGN KEY (`section_id`) REFERENCES `sections` (`id`)', 'DO 0');--> statement-breakpoint
PREPARE q FROM @q;--> statement-breakpoint
EXECUTE q;--> statement-breakpoint
DEALLOCATE PREPARE q;--> statement-breakpoint
SET @q = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'vendors' AND column_name = 'section_id') = 0, 'ALTER TABLE `vendors` ADD COLUMN `section_id` bigint unsigned NOT NULL DEFAULT 1 AFTER `id`, ADD CONSTRAINT `vendors_section_id_sections_id_fk` FOREIGN KEY (`section_id`) REFERENCES `sections` (`id`)', 'DO 0');--> statement-breakpoint
PREPARE q FROM @q;--> statement-breakpoint
EXECUTE q;--> statement-breakpoint
DEALLOCATE PREPARE q;
