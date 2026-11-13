CREATE TABLE `instruction_steps` (
	`instruction_id` text NOT NULL,
	`position` integer NOT NULL,
	`step_id` text,
	`text` text NOT NULL,
	`duration` text,
	`image` text,
	`video` text,
	`instruction` text,
	`sync_end` integer DEFAULT false NOT NULL,
	`group` text,
	`optional` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`instruction_id`) REFERENCES `instructions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `instruction_steps_position_unique` ON `instruction_steps` (`instruction_id`,`position`);--> statement-breakpoint
ALTER TABLE `instructions` ADD `tools` text;--> statement-breakpoint
ALTER TABLE `instructions` ADD `ingredients` text;