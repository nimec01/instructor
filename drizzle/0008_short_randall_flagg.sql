CREATE TABLE `instruction_group_grants` (
	`instruction_id` text NOT NULL,
	`group_id` text NOT NULL,
	`view` integer DEFAULT false NOT NULL,
	`edit` integer DEFAULT false NOT NULL,
	`duplicate` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`instruction_id`) REFERENCES `instructions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`) REFERENCES `sharing_groups`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `instruction_group_grants_instruction_group_unique` ON `instruction_group_grants` (`instruction_id`,`group_id`);--> statement-breakpoint
CREATE INDEX `instruction_group_grants_group_id_idx` ON `instruction_group_grants` (`group_id`);