CREATE TABLE `instruction_audience_grants` (
	`instruction_id` text NOT NULL,
	`audience` text NOT NULL,
	`view` integer DEFAULT false NOT NULL,
	`edit` integer DEFAULT false NOT NULL,
	`duplicate` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`instruction_id`) REFERENCES `instructions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `instruction_audience_grants_instruction_audience_unique` ON `instruction_audience_grants` (`instruction_id`,`audience`);