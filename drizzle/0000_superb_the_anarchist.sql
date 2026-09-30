CREATE TABLE `exams` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`data` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE INDEX `idx_exams_owner_updated` ON `exams` (`owner`,`updated_at`);--> statement-breakpoint
CREATE TABLE `generation_usage` (
	`day` text PRIMARY KEY NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL
);
