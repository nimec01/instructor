CREATE TABLE `media_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`instruction_id` text,
	`draft_id` text,
	`target_instruction_id` text,
	`object_key` text NOT NULL,
	`original_filename` text NOT NULL,
	`content_type` text NOT NULL,
	`size` integer NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_assets_object_key_unique` ON `media_assets` (`object_key`);--> statement-breakpoint
CREATE INDEX `media_assets_instruction_id_idx` ON `media_assets` (`instruction_id`);--> statement-breakpoint
CREATE INDEX `media_assets_cleanup_idx` ON `media_assets` (`status`,`created_at`);