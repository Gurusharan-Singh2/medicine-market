-- Performance indexes for storefront catalogue listing, multi-category filter, stock availability, and core operations.
CREATE INDEX `products_active_restricted_pop_idx` ON `products` (`active`, `restricted`, `popularity`, `id`);
CREATE INDEX `products_active_restricted_mrp_idx` ON `products` (`active`, `restricted`, `mrp`);
CREATE INDEX `products_cat_active_idx` ON `products` (`category_id`, `active`, `restricted`);
CREATE INDEX `pc_cat_prod_idx` ON `product_categories` (`category_id`, `product_id`);
CREATE INDEX `inv_product_active_price_idx` ON `vendor_inventory` (`product_id`, `active`, `price`);
CREATE INDEX `batches_inv_expiry_qty_idx` ON `inventory_batches` (`inventory_id`, `expiry`, `qty`);
CREATE INDEX `categories_parent_sort_idx` ON `categories` (`parent_id`, `sort_order`);

CREATE INDEX `orders_status_created_idx` ON `orders` (`status`, `created_at`);
CREATE INDEX `sessions_expires_idx` ON `sessions` (`expires_at`);
CREATE INDEX `otp_expires_idx` ON `otp_codes` (`expires_at`);
CREATE INDEX `dpl_created_idx` ON `delivery_partner_locations` (`created_at`);
CREATE INDEX `vendors_kyc_accepting_idx` ON `vendors` (`kyc_status`, `accepting_orders`);
CREATE INDEX `rx_status_created_idx` ON `prescriptions` (`status`, `created_at`);
CREATE INDEX `tickets_status_created_idx` ON `support_tickets` (`status`, `created_at`);
CREATE INDEX `banners_active_sort_idx` ON `banners` (`active`, `sort_order`);
CREATE INDEX `lab_tests_cat_pop_idx` ON `lab_tests` (`category`, `popular`);
CREATE INDEX `doctors_ver_pub_city_idx` ON `doctors` (`verification_status`, `published`, `city_id`);
CREATE INDEX `coupons_active_valid_idx` ON `coupons` (`active`, `valid_to`);
