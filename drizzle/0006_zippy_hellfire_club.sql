CREATE TABLE `sharing_group_join_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `sharing_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sharing_group_join_requests_group_user_unique` ON `sharing_group_join_requests` (`group_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `sharing_group_join_requests_group_status_idx` ON `sharing_group_join_requests` (`group_id`,`status`);--> statement-breakpoint
CREATE TABLE `sharing_group_members` (
	`group_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text DEFAULT 'member' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `sharing_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sharing_group_members_group_user_unique` ON `sharing_group_members` (`group_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `sharing_group_members_user_id_idx` ON `sharing_group_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `sharing_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`directory_visible` integer DEFAULT true NOT NULL,
	`join_requests_enabled` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sharing_groups_owner_id_idx` ON `sharing_groups` (`owner_id`);--> statement-breakpoint
ALTER TABLE `auth_settings` ADD `group_creation_policy` text DEFAULT 'any-user' NOT NULL;