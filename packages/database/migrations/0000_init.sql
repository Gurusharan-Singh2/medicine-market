CREATE TABLE `addresses` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`label` varchar(40) NOT NULL DEFAULT 'Home',
	`recipient_name` varchar(120) NOT NULL,
	`phone` varchar(20) NOT NULL,
	`line1` varchar(255) NOT NULL,
	`line2` varchar(255),
	`landmark` varchar(120),
	`city` varchar(80) NOT NULL,
	`pincode` varchar(10) NOT NULL,
	`lat` decimal(10,7) NOT NULL,
	`lng` decimal(10,7) NOT NULL,
	`is_default` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `addresses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`actor_id` bigint unsigned,
	`actor_role` varchar(20),
	`action` varchar(80) NOT NULL,
	`entity` varchar(40) NOT NULL,
	`entity_id` varchar(40),
	`meta` json,
	`ip` varchar(64),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `banners` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`title` varchar(120) NOT NULL,
	`subtitle` varchar(200),
	`cta` varchar(40),
	`href` varchar(200) NOT NULL,
	`tone` varchar(20) NOT NULL DEFAULT 'green',
	`sort_order` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	CONSTRAINT `banners_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blog_categories` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(80) NOT NULL,
	`slug` varchar(80) NOT NULL,
	CONSTRAINT `blog_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `blog_categories_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `blog_posts` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`slug` varchar(180) NOT NULL,
	`title` varchar(200) NOT NULL,
	`excerpt` varchar(400) NOT NULL,
	`body` text NOT NULL,
	`category_id` bigint unsigned NOT NULL,
	`tags` varchar(255),
	`image_url` varchar(255),
	`author_name` varchar(120) NOT NULL,
	`author_bio` varchar(255),
	`reviewer_name` varchar(120),
	`reviewer_credentials` varchar(160),
	`status` enum('draft','in_review','approved','published','archived') NOT NULL DEFAULT 'draft',
	`publish_at` datetime,
	`medically_reviewed_at` datetime,
	`next_review_date` date,
	`seo_title` varchar(200),
	`seo_description` varchar(300),
	`is_demo` boolean NOT NULL DEFAULT true,
	`created_by` bigint unsigned,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `blog_posts_id` PRIMARY KEY(`id`),
	CONSTRAINT `blog_posts_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `brands` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(100) NOT NULL,
	`slug` varchar(100) NOT NULL,
	CONSTRAINT `brands_id` PRIMARY KEY(`id`),
	CONSTRAINT `brands_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `cart_items` (
	`cart_id` bigint unsigned NOT NULL,
	`product_id` bigint unsigned NOT NULL,
	`qty` int NOT NULL,
	CONSTRAINT `cart_items_cart_id_product_id_pk` PRIMARY KEY(`cart_id`,`product_id`)
);
--> statement-breakpoint
CREATE TABLE `carts` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned,
	`guest_token` varchar(64),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `carts_id` PRIMARY KEY(`id`),
	CONSTRAINT `carts_user_uq` UNIQUE(`user_id`),
	CONSTRAINT `carts_guest_uq` UNIQUE(`guest_token`)
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`parent_id` bigint unsigned,
	`name` varchar(100) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`icon` varchar(40) NOT NULL DEFAULT 'pill',
	`color` varchar(20) NOT NULL DEFAULT '#e8f5ee',
	`sort_order` int NOT NULL DEFAULT 0,
	`commission_pct` decimal(5,2),
	CONSTRAINT `categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `categories_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `cities` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(80) NOT NULL,
	`slug` varchar(80) NOT NULL,
	`state` varchar(80) NOT NULL,
	`lat` decimal(10,7) NOT NULL,
	`lng` decimal(10,7) NOT NULL,
	`max_radius_km` decimal(5,2),
	`active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `cities_id` PRIMARY KEY(`id`),
	CONSTRAINT `cities_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `commission_rules` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`scope` enum('global','category','vendor','lab_booking','appointment') NOT NULL,
	`scope_id` bigint unsigned,
	`pct` decimal(5,2) NOT NULL DEFAULT '0.00',
	`fixed` decimal(12,2) NOT NULL DEFAULT '0.00',
	`active` boolean NOT NULL DEFAULT true,
	CONSTRAINT `commission_rules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `compositions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(160) NOT NULL,
	CONSTRAINT `compositions_id` PRIMARY KEY(`id`),
	CONSTRAINT `compositions_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `coupons` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`code` varchar(30) NOT NULL,
	`description` varchar(160) NOT NULL,
	`type` enum('percent','flat') NOT NULL,
	`value` decimal(12,2) NOT NULL,
	`max_discount` decimal(12,2),
	`min_order` decimal(12,2) NOT NULL DEFAULT '0.00',
	`usage_limit` int,
	`used` int NOT NULL DEFAULT 0,
	`valid_to` datetime,
	`sponsored_by` enum('platform','vendor') NOT NULL DEFAULT 'platform',
	`active` boolean NOT NULL DEFAULT true,
	CONSTRAINT `coupons_id` PRIMARY KEY(`id`),
	CONSTRAINT `coupons_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `customer_profiles` (
	`user_id` bigint unsigned NOT NULL,
	`gender` varchar(20),
	`dob` date,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `customer_profiles_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `delivery_assignments` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`order_id` bigint unsigned NOT NULL,
	`partner_id` bigint unsigned NOT NULL,
	`status` enum('offered','accepted','rejected','expired','completed','failed','cancelled') NOT NULL DEFAULT 'offered',
	`pickup_km` decimal(6,2) NOT NULL,
	`drop_km` decimal(6,2) NOT NULL,
	`earnings_estimate` decimal(12,2) NOT NULL,
	`payout_rule_id` bigint unsigned,
	`rule_snapshot` json NOT NULL,
	`proof_note` varchar(255),
	`failure_reason` varchar(255),
	`offered_at` datetime NOT NULL,
	`expires_at` datetime NOT NULL,
	`responded_at` datetime,
	`arrived_pickup_at` datetime,
	`picked_up_at` datetime,
	`completed_at` datetime,
	CONSTRAINT `delivery_assignments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `delivery_earnings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`assignment_id` bigint unsigned NOT NULL,
	`partner_id` bigint unsigned NOT NULL,
	`order_id` bigint unsigned NOT NULL,
	`kind` enum('delivery','cancellation','return') NOT NULL DEFAULT 'delivery',
	`breakdown` json NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`tip` decimal(12,2) NOT NULL DEFAULT '0.00',
	`status` enum('pending','in_payout','paid') NOT NULL DEFAULT 'pending',
	`settlement_id` bigint unsigned,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `delivery_earnings_id` PRIMARY KEY(`id`),
	CONSTRAINT `de_assignment_kind_uq` UNIQUE(`assignment_id`,`kind`)
);
--> statement-breakpoint
CREATE TABLE `delivery_partner_documents` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`partner_id` bigint unsigned NOT NULL,
	`type` varchar(40) NOT NULL,
	`storage_key` varchar(255) NOT NULL,
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `delivery_partner_documents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `delivery_partner_locations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`partner_id` bigint unsigned NOT NULL,
	`order_id` bigint unsigned,
	`lat` decimal(10,7) NOT NULL,
	`lng` decimal(10,7) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `delivery_partner_locations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `delivery_partners` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`name` varchar(120) NOT NULL,
	`phone` varchar(20) NOT NULL,
	`email` varchar(190),
	`photo_url` varchar(255),
	`vehicle_type` enum('bicycle','scooter','motorcycle','ev') NOT NULL DEFAULT 'motorcycle',
	`vehicle_no` varchar(20),
	`driving_licence_no` varchar(40),
	`payout_enc` text,
	`emergency_contact` varchar(120),
	`city_id` bigint unsigned NOT NULL,
	`zone_id` bigint unsigned,
	`kyc_status` enum('pending','approved','rejected','suspended') NOT NULL DEFAULT 'pending',
	`online` boolean NOT NULL DEFAULT false,
	`last_lat` decimal(10,7),
	`last_lng` decimal(10,7),
	`last_seen_at` datetime,
	`rating` decimal(3,2) NOT NULL DEFAULT '4.70',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `delivery_partners_id` PRIMARY KEY(`id`),
	CONSTRAINT `dp_user_uq` UNIQUE(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `doctor_appointments` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`code` varchar(20) NOT NULL,
	`doctor_id` bigint unsigned NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`patient_name` varchar(120) NOT NULL,
	`patient_phone` varchar(20) NOT NULL,
	`date` date NOT NULL,
	`time` varchar(5) NOT NULL,
	`reason` varchar(255),
	`status` enum('requested','confirmed','completed','cancelled','no_show') NOT NULL DEFAULT 'requested',
	`fee` decimal(12,2) NOT NULL,
	`service_fee` decimal(12,2) NOT NULL DEFAULT '0.00',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `doctor_appointments_id` PRIMARY KEY(`id`),
	CONSTRAINT `doctor_appointments_code_unique` UNIQUE(`code`),
	CONSTRAINT `appt_doctor_slot_uq` UNIQUE(`doctor_id`,`date`,`time`)
);
--> statement-breakpoint
CREATE TABLE `doctors` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned,
	`slug` varchar(160) NOT NULL,
	`name` varchar(120) NOT NULL,
	`specialization_id` bigint unsigned NOT NULL,
	`qualifications` varchar(200) NOT NULL,
	`registration_no` varchar(60) NOT NULL,
	`experience_years` int NOT NULL,
	`clinic_name` varchar(160) NOT NULL,
	`clinic_address` varchar(255) NOT NULL,
	`clinic_phone` varchar(20),
	`lat` decimal(10,7) NOT NULL,
	`lng` decimal(10,7) NOT NULL,
	`city_id` bigint unsigned NOT NULL,
	`fee` decimal(12,2) NOT NULL,
	`languages` varchar(160) NOT NULL,
	`about` text,
	`photo_url` varchar(255),
	`schedule` json NOT NULL,
	`verification_status` enum('pending','verified','rejected') NOT NULL DEFAULT 'pending',
	`published` boolean NOT NULL DEFAULT false,
	`is_demo` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `doctors_id` PRIMARY KEY(`id`),
	CONSTRAINT `doctors_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `inventory_adjustments` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`inventory_id` bigint unsigned NOT NULL,
	`delta` int NOT NULL,
	`reason` varchar(120) NOT NULL,
	`actor_id` bigint unsigned,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_adjustments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `inventory_batches` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`inventory_id` bigint unsigned NOT NULL,
	`batch_no` varchar(40) NOT NULL,
	`expiry` date NOT NULL,
	`qty` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_batches_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lab_bookings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`code` varchar(20) NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`lab_id` bigint unsigned NOT NULL,
	`test_id` bigint unsigned NOT NULL,
	`patient_name` varchar(120) NOT NULL,
	`patient_age` int NOT NULL,
	`patient_gender` varchar(20) NOT NULL,
	`mode` enum('home','visit') NOT NULL,
	`slot_date` date NOT NULL,
	`slot_time` varchar(5) NOT NULL,
	`address_snapshot` json,
	`amount` decimal(12,2) NOT NULL,
	`payment_method` enum('upi','card','netbanking','cod') NOT NULL,
	`payment_status` enum('pending','paid','failed','refunded','cod_pending','cod_collected') NOT NULL DEFAULT 'pending',
	`status` enum('booked','confirmed','phlebotomist_assigned','sample_collected','processing','report_ready','cancelled') NOT NULL DEFAULT 'booked',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lab_bookings_id` PRIMARY KEY(`id`),
	CONSTRAINT `lab_bookings_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `lab_reports` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`booking_id` bigint unsigned NOT NULL,
	`storage_key` varchar(255) NOT NULL,
	`mime` varchar(60) NOT NULL,
	`uploaded_by` bigint unsigned NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lab_reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lab_test_prices` (
	`lab_id` bigint unsigned NOT NULL,
	`test_id` bigint unsigned NOT NULL,
	`price` decimal(12,2) NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	CONSTRAINT `lab_test_prices_lab_id_test_id_pk` PRIMARY KEY(`lab_id`,`test_id`)
);
--> statement-breakpoint
CREATE TABLE `lab_tests` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`slug` varchar(160) NOT NULL,
	`name` varchar(180) NOT NULL,
	`category` varchar(60) NOT NULL,
	`is_package` boolean NOT NULL DEFAULT false,
	`includes` json,
	`parameters` int NOT NULL DEFAULT 1,
	`sample_type` varchar(60) NOT NULL,
	`preparation` varchar(255),
	`report_hours` int NOT NULL DEFAULT 24,
	`description` text,
	`mrp` decimal(12,2) NOT NULL,
	`popular` boolean NOT NULL DEFAULT false,
	`is_demo` boolean NOT NULL DEFAULT true,
	CONSTRAINT `lab_tests_id` PRIMARY KEY(`id`),
	CONSTRAINT `lab_tests_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `laboratories` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`name` varchar(160) NOT NULL,
	`slug` varchar(160) NOT NULL,
	`accreditation` varchar(120),
	`licence_no` varchar(80) NOT NULL,
	`address` varchar(255) NOT NULL,
	`lat` decimal(10,7) NOT NULL,
	`lng` decimal(10,7) NOT NULL,
	`city_id` bigint unsigned NOT NULL,
	`home_collection` boolean NOT NULL DEFAULT true,
	`service_radius_km` decimal(5,2) NOT NULL DEFAULT '8.00',
	`open_time` varchar(5) NOT NULL DEFAULT '07:00',
	`close_time` varchar(5) NOT NULL DEFAULT '19:00',
	`slot_minutes` int NOT NULL DEFAULT 60,
	`slot_capacity` int NOT NULL DEFAULT 3,
	`kyc_status` enum('pending','approved','rejected','suspended') NOT NULL DEFAULT 'pending',
	`rating` decimal(3,2) NOT NULL DEFAULT '4.50',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `laboratories_id` PRIMARY KEY(`id`),
	CONSTRAINT `laboratories_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `ledger_entries` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`txn_id` varchar(80) NOT NULL,
	`account` enum('customer_payments','cod_receivable','vendor_payable','platform_commission','platform_fee_revenue','delivery_fee_revenue','delivery_partner_payable','delivery_expense','lab_payable','doctor_payable','tax_payable','discount_expense','refunds','settlements_paid','adjustments') NOT NULL,
	`party_type` varchar(20),
	`party_id` bigint unsigned,
	`ref_type` varchar(30) NOT NULL,
	`ref_id` bigint unsigned NOT NULL,
	`debit` decimal(12,2) NOT NULL DEFAULT '0.00',
	`credit` decimal(12,2) NOT NULL DEFAULT '0.00',
	`memo` varchar(255),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ledger_entries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `ledger_transactions` (
	`txn_id` varchar(80) NOT NULL,
	`kind` varchar(40) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ledger_transactions_txn_id` PRIMARY KEY(`txn_id`)
);
--> statement-breakpoint
CREATE TABLE `legal_documents` (
	`slug` varchar(60) NOT NULL,
	`title` varchar(120) NOT NULL,
	`body` text NOT NULL,
	`status` enum('draft_requires_legal_review','approved') NOT NULL DEFAULT 'draft_requires_legal_review',
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `legal_documents_slug` PRIMARY KEY(`slug`)
);
--> statement-breakpoint
CREATE TABLE `manufacturers` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(140) NOT NULL,
	CONSTRAINT `manufacturers_id` PRIMARY KEY(`id`),
	CONSTRAINT `manufacturers_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`channel` enum('in_app','push','sms','email','whatsapp') NOT NULL,
	`template` varchar(60) NOT NULL,
	`title` varchar(160) NOT NULL,
	`body` varchar(500) NOT NULL,
	`link` varchar(200),
	`status` enum('queued','sent','failed') NOT NULL DEFAULT 'queued',
	`attempts` int NOT NULL DEFAULT 0,
	`read_at` datetime,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`order_id` bigint unsigned NOT NULL,
	`product_id` bigint unsigned NOT NULL,
	`name` varchar(180) NOT NULL,
	`pack_size` varchar(60) NOT NULL,
	`qty` int NOT NULL,
	`unit_price` decimal(12,2) NOT NULL,
	`mrp` decimal(12,2) NOT NULL,
	`gst_pct` decimal(5,2) NOT NULL,
	`rx_required` boolean NOT NULL DEFAULT false,
	`batch_no` varchar(40),
	`expiry` date,
	CONSTRAINT `order_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `order_status_history` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`order_id` bigint unsigned NOT NULL,
	`status` enum('pending_payment','rx_review','awaiting_vendor','vendor_accepted','preparing','ready_for_pickup','searching_partner','partner_assigned','going_to_pickup','arrived_at_pharmacy','picked_up','out_for_delivery','arrived_at_customer','delivered','delivery_failed','returned_to_vendor','cancelled') NOT NULL,
	`note` varchar(255),
	`actor_id` bigint unsigned,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `order_status_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`code` varchar(20) NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`address_id` bigint unsigned,
	`address_snapshot` json NOT NULL,
	`delivery_lat` decimal(10,7) NOT NULL,
	`delivery_lng` decimal(10,7) NOT NULL,
	`city_id` bigint unsigned,
	`zone_id` bigint unsigned,
	`vendor_id` bigint unsigned,
	`prescription_id` bigint unsigned,
	`rx_required` boolean NOT NULL DEFAULT false,
	`status` enum('pending_payment','rx_review','awaiting_vendor','vendor_accepted','preparing','ready_for_pickup','searching_partner','partner_assigned','going_to_pickup','arrived_at_pharmacy','picked_up','out_for_delivery','arrived_at_customer','delivered','delivery_failed','returned_to_vendor','cancelled') NOT NULL DEFAULT 'pending_payment',
	`items_total` decimal(12,2) NOT NULL,
	`mrp_total` decimal(12,2) NOT NULL,
	`discount` decimal(12,2) NOT NULL DEFAULT '0.00',
	`coupon_code` varchar(30),
	`delivery_fee` decimal(12,2) NOT NULL DEFAULT '0.00',
	`platform_fee` decimal(12,2) NOT NULL DEFAULT '0.00',
	`tax_included` decimal(12,2) NOT NULL DEFAULT '0.00',
	`tip` decimal(12,2) NOT NULL DEFAULT '0.00',
	`total` decimal(12,2) NOT NULL,
	`commission` decimal(12,2) NOT NULL DEFAULT '0.00',
	`payment_method` enum('upi','card','netbanking','cod') NOT NULL,
	`payment_status` enum('pending','paid','failed','refunded','partially_refunded','cod_pending','cod_collected') NOT NULL DEFAULT 'pending',
	`pickup_otp` varchar(6) NOT NULL,
	`delivery_otp` varchar(6) NOT NULL,
	`straight_km` decimal(6,2),
	`road_km` decimal(6,2),
	`eta_mins` int,
	`cancel_reason` varchar(255),
	`delivered_at` datetime,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `orders_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `otp_codes` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`target` varchar(190) NOT NULL,
	`purpose` varchar(30) NOT NULL DEFAULT 'login',
	`code_hash` varchar(64) NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`expires_at` datetime NOT NULL,
	`consumed_at` datetime,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `otp_codes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `payment_webhook_events` (
	`id` varchar(80) NOT NULL,
	`provider` varchar(30) NOT NULL,
	`type` varchar(60) NOT NULL,
	`payload` json NOT NULL,
	`processed_at` datetime,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `payment_webhook_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`ref_type` enum('order','lab_booking','appointment') NOT NULL,
	`ref_id` bigint unsigned NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`method` enum('upi','card','netbanking','cod') NOT NULL,
	`provider` varchar(30) NOT NULL,
	`provider_order_id` varchar(80),
	`provider_payment_id` varchar(80),
	`status` enum('created','paid','failed','refunded','partially_refunded') NOT NULL DEFAULT 'created',
	`idempotency_key` varchar(80) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `payments_id` PRIMARY KEY(`id`),
	CONSTRAINT `payments_idempotency_key_unique` UNIQUE(`idempotency_key`),
	CONSTRAINT `payments_provider_order_uq` UNIQUE(`provider_order_id`)
);
--> statement-breakpoint
CREATE TABLE `payout_rules` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`city_id` bigint unsigned,
	`zone_id` bigint unsigned,
	`version` int NOT NULL DEFAULT 1,
	`base_pay` decimal(12,2) NOT NULL,
	`included_km` decimal(5,2) NOT NULL,
	`per_km` decimal(12,2) NOT NULL,
	`distance_slabs` json,
	`order_value_pct` decimal(5,2) NOT NULL DEFAULT '0.00',
	`order_value_cap` decimal(12,2),
	`order_value_slabs` json,
	`min_payout` decimal(12,2) NOT NULL,
	`max_payout` decimal(12,2),
	`peak_multiplier` decimal(4,2) NOT NULL DEFAULT '1.00',
	`peak_hours` json,
	`weekend_bonus` decimal(12,2) NOT NULL DEFAULT '0.00',
	`weather_bonus` decimal(12,2) NOT NULL DEFAULT '0.00',
	`waiting_free_mins` int NOT NULL DEFAULT 10,
	`waiting_per_min` decimal(12,2) NOT NULL DEFAULT '0.00',
	`cancellation_comp` decimal(12,2) NOT NULL DEFAULT '0.00',
	`return_comp` decimal(12,2) NOT NULL DEFAULT '0.00',
	`effective_from` datetime NOT NULL,
	`effective_to` datetime,
	`active` boolean NOT NULL DEFAULT true,
	`created_by` bigint unsigned,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `payout_rules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `permissions` (
	`key` varchar(80) NOT NULL,
	`description` varchar(255) NOT NULL,
	CONSTRAINT `permissions_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `prescription_reviews` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`prescription_id` bigint unsigned NOT NULL,
	`reviewer_id` bigint unsigned NOT NULL,
	`action` enum('approved','rejected','needs_clarity','viewed') NOT NULL,
	`reason` varchar(500),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `prescription_reviews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `prescriptions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`storage_key` varchar(255) NOT NULL,
	`mime` varchar(60) NOT NULL,
	`patient_name` varchar(120),
	`doctor_name` varchar(120),
	`customer_note` varchar(500),
	`wants_assistance` boolean NOT NULL DEFAULT false,
	`status` enum('pending','approved','rejected','needs_clarity') NOT NULL DEFAULT 'pending',
	`reviewer_id` bigint unsigned,
	`review_reason` varchar(500),
	`reviewed_at` datetime,
	`valid_till` date,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `prescriptions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`slug` varchar(160) NOT NULL,
	`name` varchar(180) NOT NULL,
	`category_id` bigint unsigned NOT NULL,
	`brand_id` bigint unsigned,
	`manufacturer_id` bigint unsigned,
	`composition_id` bigint unsigned,
	`strength` varchar(60),
	`form` varchar(40) NOT NULL DEFAULT 'Tablet',
	`pack_size` varchar(60) NOT NULL,
	`mrp` decimal(12,2) NOT NULL,
	`gst_pct` decimal(5,2) NOT NULL DEFAULT '12.00',
	`rx_required` boolean NOT NULL DEFAULT false,
	`restricted` boolean NOT NULL DEFAULT false,
	`schedule` varchar(20),
	`description` text,
	`storage` varchar(255),
	`image_url` varchar(255),
	`verified` boolean NOT NULL DEFAULT false,
	`reviewed_by` varchar(120),
	`reviewed_at` datetime,
	`is_demo` boolean NOT NULL DEFAULT true,
	`active` boolean NOT NULL DEFAULT true,
	`popularity` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `products_id` PRIMARY KEY(`id`),
	CONSTRAINT `products_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `refunds` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`payment_id` bigint unsigned NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`reason` varchar(255) NOT NULL,
	`status` enum('requested','processed','failed') NOT NULL DEFAULT 'requested',
	`idempotency_key` varchar(80) NOT NULL,
	`actor_id` bigint unsigned,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`processed_at` datetime,
	CONSTRAINT `refunds_id` PRIMARY KEY(`id`),
	CONSTRAINT `refunds_idempotency_key_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `role_permissions` (
	`role` enum('customer','vendor','delivery','lab','doctor','admin','support') NOT NULL,
	`permission` varchar(80) NOT NULL,
	CONSTRAINT `role_permissions_role_permission_pk` PRIMARY KEY(`role`,`permission`)
);
--> statement-breakpoint
CREATE TABLE `sample_collections` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`booking_id` bigint unsigned NOT NULL,
	`phlebotomist_name` varchar(120) NOT NULL,
	`phlebotomist_phone` varchar(20),
	`status` enum('assigned','on_the_way','collected','handed_to_lab') NOT NULL DEFAULT 'assigned',
	`collected_at` datetime,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sample_collections_id` PRIMARY KEY(`id`),
	CONSTRAINT `sample_collections_booking_id_unique` UNIQUE(`booking_id`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` varchar(64) NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`user_agent` varchar(255),
	`ip` varchar(64),
	`expires_at` datetime NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` varchar(80) NOT NULL,
	`value` json NOT NULL,
	`description` varchar(255),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `settings_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `settlements` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`party_type` enum('vendor','delivery','lab','doctor') NOT NULL,
	`party_id` bigint unsigned NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`period_start` datetime NOT NULL,
	`period_end` datetime NOT NULL,
	`status` enum('pending','processing','paid','failed') NOT NULL DEFAULT 'pending',
	`reference` varchar(80),
	`idempotency_key` varchar(80) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`paid_at` datetime,
	CONSTRAINT `settlements_id` PRIMARY KEY(`id`),
	CONSTRAINT `settlements_idempotency_key_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `specializations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(100) NOT NULL,
	`slug` varchar(100) NOT NULL,
	CONSTRAINT `specializations_id` PRIMARY KEY(`id`),
	CONSTRAINT `specializations_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `support_tickets` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`order_id` bigint unsigned,
	`category` varchar(40) NOT NULL,
	`subject` varchar(160) NOT NULL,
	`message` text NOT NULL,
	`status` enum('open','in_progress','resolved','closed') NOT NULL DEFAULT 'open',
	`assigned_to` bigint unsigned,
	`resolution` varchar(500),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `support_tickets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`role` enum('customer','vendor','delivery','lab','doctor','admin','support') NOT NULL DEFAULT 'customer',
	`name` varchar(120),
	`phone` varchar(20),
	`email` varchar(190),
	`password_hash` varchar(255),
	`totp_secret` varchar(64),
	`status` enum('active','suspended','deletion_requested','deleted') NOT NULL DEFAULT 'active',
	`marketing_consent` boolean NOT NULL DEFAULT false,
	`data_consent_at` datetime,
	`deletion_requested_at` datetime,
	`last_login_at` datetime,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_phone_uq` UNIQUE(`phone`),
	CONSTRAINT `users_email_uq` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `vendor_assignments` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`order_id` bigint unsigned NOT NULL,
	`vendor_id` bigint unsigned NOT NULL,
	`status` enum('offered','accepted','rejected','expired','cancelled') NOT NULL DEFAULT 'offered',
	`rank` int NOT NULL,
	`score` decimal(8,3),
	`distance_km` decimal(6,2),
	`reason` varchar(255),
	`offered_at` datetime NOT NULL,
	`expires_at` datetime NOT NULL,
	`responded_at` datetime,
	CONSTRAINT `vendor_assignments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `vendor_documents` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`vendor_id` bigint unsigned NOT NULL,
	`type` varchar(40) NOT NULL,
	`storage_key` varchar(255) NOT NULL,
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `vendor_documents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `vendor_inventory` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`vendor_id` bigint unsigned NOT NULL,
	`product_id` bigint unsigned NOT NULL,
	`price` decimal(12,2) NOT NULL,
	`stock` int NOT NULL DEFAULT 0,
	`reserved` int NOT NULL DEFAULT 0,
	`low_stock_at` int NOT NULL DEFAULT 5,
	`active` boolean NOT NULL DEFAULT true,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `vendor_inventory_id` PRIMARY KEY(`id`),
	CONSTRAINT `inv_vendor_product_uq` UNIQUE(`vendor_id`,`product_id`)
);
--> statement-breakpoint
CREATE TABLE `vendor_licences` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`vendor_id` bigint unsigned NOT NULL,
	`type` enum('retail','wholesale') NOT NULL,
	`licence_no` varchar(80) NOT NULL,
	`pharmacist_name` varchar(120),
	`pharmacist_reg_no` varchar(80),
	`valid_to` date NOT NULL,
	`verified` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `vendor_licences_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `vendors` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`business_name` varchar(160) NOT NULL,
	`owner_name` varchar(120) NOT NULL,
	`phone` varchar(20) NOT NULL,
	`email` varchar(190) NOT NULL,
	`address` varchar(255) NOT NULL,
	`lat` decimal(10,7) NOT NULL,
	`lng` decimal(10,7) NOT NULL,
	`city_id` bigint unsigned NOT NULL,
	`zone_id` bigint unsigned,
	`gstin` varchar(20),
	`bank_account_enc` text,
	`open_time` varchar(5) NOT NULL DEFAULT '08:00',
	`close_time` varchar(5) NOT NULL DEFAULT '22:00',
	`open_24x7` boolean NOT NULL DEFAULT false,
	`service_radius_km` decimal(5,2) NOT NULL DEFAULT '6.00',
	`kyc_status` enum('pending','approved','rejected','suspended') NOT NULL DEFAULT 'pending',
	`kyc_note` varchar(255),
	`accepting_orders` boolean NOT NULL DEFAULT true,
	`rating` decimal(3,2) NOT NULL DEFAULT '4.50',
	`acceptance_rate` decimal(5,2) NOT NULL DEFAULT '95.00',
	`avg_prep_mins` int NOT NULL DEFAULT 10,
	`commission_pct` decimal(5,2),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `vendors_id` PRIMARY KEY(`id`),
	CONSTRAINT `vendors_user_uq` UNIQUE(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `wishlist` (
	`user_id` bigint unsigned NOT NULL,
	`product_id` bigint unsigned NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `wishlist_user_id_product_id_pk` PRIMARY KEY(`user_id`,`product_id`)
);
--> statement-breakpoint
CREATE TABLE `zones` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`city_id` bigint unsigned NOT NULL,
	`name` varchar(80) NOT NULL,
	`slug` varchar(80) NOT NULL,
	`center_lat` decimal(10,7) NOT NULL,
	`center_lng` decimal(10,7) NOT NULL,
	`radius_km` decimal(5,2) NOT NULL,
	`max_radius_km` decimal(5,2),
	`polygon` json,
	`active` boolean NOT NULL DEFAULT true,
	CONSTRAINT `zones_id` PRIMARY KEY(`id`),
	CONSTRAINT `zones_city_slug_uq` UNIQUE(`city_id`,`slug`)
);
--> statement-breakpoint
ALTER TABLE `addresses` ADD CONSTRAINT `addresses_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `blog_posts` ADD CONSTRAINT `blog_posts_category_id_blog_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `blog_categories`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `cart_items` ADD CONSTRAINT `cart_items_cart_id_carts_id_fk` FOREIGN KEY (`cart_id`) REFERENCES `carts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `cart_items` ADD CONSTRAINT `cart_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `carts` ADD CONSTRAINT `carts_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `customer_profiles` ADD CONSTRAINT `customer_profiles_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `delivery_assignments` ADD CONSTRAINT `delivery_assignments_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `delivery_assignments` ADD CONSTRAINT `delivery_assignments_partner_id_delivery_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `delivery_partners`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `delivery_earnings` ADD CONSTRAINT `delivery_earnings_assignment_id_delivery_assignments_id_fk` FOREIGN KEY (`assignment_id`) REFERENCES `delivery_assignments`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `delivery_earnings` ADD CONSTRAINT `delivery_earnings_partner_id_delivery_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `delivery_partners`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `delivery_earnings` ADD CONSTRAINT `delivery_earnings_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `delivery_partner_documents` ADD CONSTRAINT `delivery_partner_documents_partner_id_delivery_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `delivery_partners`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `delivery_partner_locations` ADD CONSTRAINT `delivery_partner_locations_partner_id_delivery_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `delivery_partners`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `delivery_partners` ADD CONSTRAINT `delivery_partners_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `delivery_partners` ADD CONSTRAINT `delivery_partners_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `delivery_partners` ADD CONSTRAINT `delivery_partners_zone_id_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `zones`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `doctor_appointments` ADD CONSTRAINT `doctor_appointments_doctor_id_doctors_id_fk` FOREIGN KEY (`doctor_id`) REFERENCES `doctors`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `doctor_appointments` ADD CONSTRAINT `doctor_appointments_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `doctors` ADD CONSTRAINT `doctors_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `doctors` ADD CONSTRAINT `doctors_specialization_id_specializations_id_fk` FOREIGN KEY (`specialization_id`) REFERENCES `specializations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `doctors` ADD CONSTRAINT `doctors_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_adjustments` ADD CONSTRAINT `inventory_adjustments_inventory_id_vendor_inventory_id_fk` FOREIGN KEY (`inventory_id`) REFERENCES `vendor_inventory`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_batches` ADD CONSTRAINT `inventory_batches_inventory_id_vendor_inventory_id_fk` FOREIGN KEY (`inventory_id`) REFERENCES `vendor_inventory`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lab_bookings` ADD CONSTRAINT `lab_bookings_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lab_bookings` ADD CONSTRAINT `lab_bookings_lab_id_laboratories_id_fk` FOREIGN KEY (`lab_id`) REFERENCES `laboratories`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lab_bookings` ADD CONSTRAINT `lab_bookings_test_id_lab_tests_id_fk` FOREIGN KEY (`test_id`) REFERENCES `lab_tests`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lab_reports` ADD CONSTRAINT `lab_reports_booking_id_lab_bookings_id_fk` FOREIGN KEY (`booking_id`) REFERENCES `lab_bookings`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lab_test_prices` ADD CONSTRAINT `lab_test_prices_lab_id_laboratories_id_fk` FOREIGN KEY (`lab_id`) REFERENCES `laboratories`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lab_test_prices` ADD CONSTRAINT `lab_test_prices_test_id_lab_tests_id_fk` FOREIGN KEY (`test_id`) REFERENCES `lab_tests`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `laboratories` ADD CONSTRAINT `laboratories_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `laboratories` ADD CONSTRAINT `laboratories_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_status_history` ADD CONSTRAINT `order_status_history_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_address_id_addresses_id_fk` FOREIGN KEY (`address_id`) REFERENCES `addresses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_zone_id_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `zones`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_vendor_id_vendors_id_fk` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_prescription_id_prescriptions_id_fk` FOREIGN KEY (`prescription_id`) REFERENCES `prescriptions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payout_rules` ADD CONSTRAINT `payout_rules_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payout_rules` ADD CONSTRAINT `payout_rules_zone_id_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `zones`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `prescription_reviews` ADD CONSTRAINT `prescription_reviews_prescription_id_prescriptions_id_fk` FOREIGN KEY (`prescription_id`) REFERENCES `prescriptions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `prescriptions` ADD CONSTRAINT `prescriptions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_brand_id_brands_id_fk` FOREIGN KEY (`brand_id`) REFERENCES `brands`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_manufacturer_id_manufacturers_id_fk` FOREIGN KEY (`manufacturer_id`) REFERENCES `manufacturers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_composition_id_compositions_id_fk` FOREIGN KEY (`composition_id`) REFERENCES `compositions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_payment_id_payments_id_fk` FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permission_permissions_key_fk` FOREIGN KEY (`permission`) REFERENCES `permissions`(`key`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sample_collections` ADD CONSTRAINT `sample_collections_booking_id_lab_bookings_id_fk` FOREIGN KEY (`booking_id`) REFERENCES `lab_bookings`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `support_tickets` ADD CONSTRAINT `support_tickets_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vendor_assignments` ADD CONSTRAINT `vendor_assignments_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vendor_assignments` ADD CONSTRAINT `vendor_assignments_vendor_id_vendors_id_fk` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vendor_documents` ADD CONSTRAINT `vendor_documents_vendor_id_vendors_id_fk` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vendor_inventory` ADD CONSTRAINT `vendor_inventory_vendor_id_vendors_id_fk` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vendor_inventory` ADD CONSTRAINT `vendor_inventory_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vendor_licences` ADD CONSTRAINT `vendor_licences_vendor_id_vendors_id_fk` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vendors` ADD CONSTRAINT `vendors_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vendors` ADD CONSTRAINT `vendors_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vendors` ADD CONSTRAINT `vendors_zone_id_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `zones`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wishlist` ADD CONSTRAINT `wishlist_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wishlist` ADD CONSTRAINT `wishlist_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `zones` ADD CONSTRAINT `zones_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `addresses_user_idx` ON `addresses` (`user_id`);--> statement-breakpoint
CREATE INDEX `audit_entity_idx` ON `audit_logs` (`entity`,`entity_id`);--> statement-breakpoint
CREATE INDEX `audit_created_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `blog_status_idx` ON `blog_posts` (`status`,`publish_at`);--> statement-breakpoint
CREATE INDEX `da_order_idx` ON `delivery_assignments` (`order_id`);--> statement-breakpoint
CREATE INDEX `da_partner_idx` ON `delivery_assignments` (`partner_id`,`status`);--> statement-breakpoint
CREATE INDEX `da_expiry_idx` ON `delivery_assignments` (`status`,`expires_at`);--> statement-breakpoint
CREATE INDEX `de_partner_idx` ON `delivery_earnings` (`partner_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `dpl_partner_idx` ON `delivery_partner_locations` (`partner_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `dpl_order_idx` ON `delivery_partner_locations` (`order_id`);--> statement-breakpoint
CREATE INDEX `dp_online_idx` ON `delivery_partners` (`online`,`kyc_status`);--> statement-breakpoint
CREATE INDEX `dp_geo_idx` ON `delivery_partners` (`last_lat`,`last_lng`);--> statement-breakpoint
CREATE INDEX `appt_user_idx` ON `doctor_appointments` (`user_id`);--> statement-breakpoint
CREATE INDEX `doctors_geo_idx` ON `doctors` (`lat`,`lng`);--> statement-breakpoint
CREATE INDEX `doctors_spec_idx` ON `doctors` (`specialization_id`);--> statement-breakpoint
CREATE INDEX `batches_inv_idx` ON `inventory_batches` (`inventory_id`);--> statement-breakpoint
CREATE INDEX `batches_expiry_idx` ON `inventory_batches` (`expiry`);--> statement-breakpoint
CREATE INDEX `lb_user_idx` ON `lab_bookings` (`user_id`);--> statement-breakpoint
CREATE INDEX `lb_lab_slot_idx` ON `lab_bookings` (`lab_id`,`slot_date`,`slot_time`);--> statement-breakpoint
CREATE INDEX `labs_geo_idx` ON `laboratories` (`lat`,`lng`);--> statement-breakpoint
CREATE INDEX `ledger_txn_idx` ON `ledger_entries` (`txn_id`);--> statement-breakpoint
CREATE INDEX `ledger_account_idx` ON `ledger_entries` (`account`,`created_at`);--> statement-breakpoint
CREATE INDEX `ledger_party_idx` ON `ledger_entries` (`party_type`,`party_id`);--> statement-breakpoint
CREATE INDEX `notif_user_idx` ON `notifications` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `order_items_order_idx` ON `order_items` (`order_id`);--> statement-breakpoint
CREATE INDEX `osh_order_idx` ON `order_status_history` (`order_id`);--> statement-breakpoint
CREATE INDEX `orders_user_idx` ON `orders` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `orders_vendor_idx` ON `orders` (`vendor_id`,`status`);--> statement-breakpoint
CREATE INDEX `orders_status_idx` ON `orders` (`status`);--> statement-breakpoint
CREATE INDEX `otp_target_idx` ON `otp_codes` (`target`,`purpose`);--> statement-breakpoint
CREATE INDEX `payments_ref_idx` ON `payments` (`ref_type`,`ref_id`);--> statement-breakpoint
CREATE INDEX `pr_scope_idx` ON `payout_rules` (`city_id`,`zone_id`,`active`);--> statement-breakpoint
CREATE INDEX `rx_user_idx` ON `prescriptions` (`user_id`);--> statement-breakpoint
CREATE INDEX `rx_status_idx` ON `prescriptions` (`status`);--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`category_id`);--> statement-breakpoint
CREATE INDEX `products_name_idx` ON `products` (`name`);--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `settlements_party_idx` ON `settlements` (`party_type`,`party_id`);--> statement-breakpoint
CREATE INDEX `tickets_status_idx` ON `support_tickets` (`status`);--> statement-breakpoint
CREATE INDEX `users_role_idx` ON `users` (`role`);--> statement-breakpoint
CREATE INDEX `va_order_idx` ON `vendor_assignments` (`order_id`);--> statement-breakpoint
CREATE INDEX `va_vendor_idx` ON `vendor_assignments` (`vendor_id`,`status`);--> statement-breakpoint
CREATE INDEX `va_expiry_idx` ON `vendor_assignments` (`status`,`expires_at`);--> statement-breakpoint
CREATE INDEX `inv_product_idx` ON `vendor_inventory` (`product_id`);--> statement-breakpoint
CREATE INDEX `vendor_licences_vendor_idx` ON `vendor_licences` (`vendor_id`);--> statement-breakpoint
CREATE INDEX `vendors_geo_idx` ON `vendors` (`lat`,`lng`);--> statement-breakpoint
CREATE INDEX `vendors_city_idx` ON `vendors` (`city_id`,`kyc_status`);