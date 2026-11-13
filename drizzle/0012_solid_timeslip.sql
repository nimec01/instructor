ALTER TABLE `instructions` ADD `allow_reference` integer DEFAULT false NOT NULL;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_instruction_steps` (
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
	FOREIGN KEY (`instruction_id`) REFERENCES `instructions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`instruction`) REFERENCES `instructions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_instruction_steps`("instruction_id", "position", "step_id", "text", "duration", "image", "video", "instruction", "sync_end", "group", "optional") SELECT "instruction_id", "position", "step_id", "text", "duration", "image", "video", "instruction", "sync_end", "group", "optional" FROM `instruction_steps`;--> statement-breakpoint
DROP TABLE `instruction_steps`;--> statement-breakpoint
ALTER TABLE `__new_instruction_steps` RENAME TO `instruction_steps`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `instruction_steps_position_unique` ON `instruction_steps` (`instruction_id`,`position`);