DROP INDEX `accounts_user_number`;--> statement-breakpoint
ALTER TABLE `accounts` ADD `chart_year` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `accounts` SET `chart_year` = CAST(strftime('%Y', `created_at`) AS INTEGER) WHERE `chart_year` = 0;--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_user_year_number` ON `accounts` (`user_id`,`chart_year`,`number`);
