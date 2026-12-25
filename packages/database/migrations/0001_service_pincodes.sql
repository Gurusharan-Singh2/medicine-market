CREATE TABLE `service_pincodes` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`pincode` varchar(6) NOT NULL,
	`city_id` bigint unsigned NOT NULL,
	`zone_id` bigint unsigned,
	`area_name` varchar(120) NOT NULL,
	`lat` decimal(10,7) NOT NULL,
	`lng` decimal(10,7) NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `service_pincodes_id` PRIMARY KEY(`id`),
	CONSTRAINT `service_pincodes_pincode_uq` UNIQUE(`pincode`)
);
--> statement-breakpoint
ALTER TABLE `service_pincodes` ADD CONSTRAINT `service_pincodes_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_pincodes` ADD CONSTRAINT `service_pincodes_zone_id_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `zones`(`id`) ON DELETE no action ON UPDATE no action;