ALTER TABLE `instructions` ADD `owner_id` text REFERENCES user(id) ON DELETE cascade;--> statement-breakpoint
CREATE INDEX `instructions_owner_id_idx` ON `instructions` (`owner_id`);