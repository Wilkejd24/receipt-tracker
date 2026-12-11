ALTER TABLE `frequent_trips` ADD `start_lat` real;--> statement-breakpoint
ALTER TABLE `frequent_trips` ADD `start_lon` real;--> statement-breakpoint
ALTER TABLE `frequent_trips` ADD `end_lat` real;--> statement-breakpoint
ALTER TABLE `frequent_trips` ADD `end_lon` real;--> statement-breakpoint
ALTER TABLE `mileage_trips` ADD `start_lat` real;--> statement-breakpoint
ALTER TABLE `mileage_trips` ADD `start_lon` real;--> statement-breakpoint
ALTER TABLE `mileage_trips` ADD `end_lat` real;--> statement-breakpoint
ALTER TABLE `mileage_trips` ADD `end_lon` real;--> statement-breakpoint
ALTER TABLE `organizations` ADD `church_label` text;--> statement-breakpoint
ALTER TABLE `organizations` ADD `church_lat` real;--> statement-breakpoint
ALTER TABLE `organizations` ADD `church_lon` real;--> statement-breakpoint
ALTER TABLE `settings` ADD `home_precision` text;