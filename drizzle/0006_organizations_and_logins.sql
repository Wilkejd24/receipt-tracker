CREATE TABLE `organizations` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT 'My organization' NOT NULL,
	`mileage_rate_checked_at` text,
	`mileage_check_months` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
-- The one organization every existing account, rate and user belongs to. The original user
-- ("me") becomes its admin; they claim the login (email + password) on first visit.
INSERT INTO `organizations` (`id`, `name`) VALUES ('default-org', 'My organization');--> statement-breakpoint
CREATE TABLE `user_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`kind` text NOT NULL,
	`email` text,
	`role` text DEFAULT 'user' NOT NULL,
	`user_id` text,
	`token_hash` text NOT NULL,
	`created_by` text NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_tokens_hash` ON `user_tokens` (`token_hash`);--> statement-breakpoint
DROP INDEX `accounts_user_year_number`;--> statement-breakpoint
ALTER TABLE `accounts` ADD `org_id` text DEFAULT 'default-org' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_org_year_number` ON `accounts` (`org_id`,`chart_year`,`number`);--> statement-breakpoint
ALTER TABLE `mileage_rates` ADD `org_id` text DEFAULT 'default-org' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `org_id` text DEFAULT 'default-org' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `email` text;--> statement-breakpoint
ALTER TABLE `users` ADD `password_hash` text;--> statement-breakpoint
ALTER TABLE `users` ADD `role` text DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `disabled_at` text;--> statement-breakpoint
ALTER TABLE `users` ADD `session_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `users_email` ON `users` (`email`);
--> statement-breakpoint
UPDATE `users` SET `role` = 'admin' WHERE `id` = 'me';--> statement-breakpoint
UPDATE `organizations` SET
  `mileage_rate_checked_at` = (SELECT `mileage_rate_checked_at` FROM `settings` WHERE `user_id` = 'me'),
  `mileage_check_months` = COALESCE((SELECT `mileage_check_months` FROM `settings` WHERE `user_id` = 'me'), 1)
WHERE `id` = 'default-org';
