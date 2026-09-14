ALTER TABLE `instructions` ADD `name` text NOT NULL;--> statement-breakpoint
ALTER TABLE `instructions` ADD `type` text;--> statement-breakpoint
ALTER TABLE `instructions` ADD `tags` text;--> statement-breakpoint
ALTER TABLE `instructions` ADD `step_count` integer NOT NULL;--> statement-breakpoint
ALTER TABLE `instructions` ADD `estimated_duration` text;