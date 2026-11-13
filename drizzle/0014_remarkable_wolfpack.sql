ALTER TABLE `instructions` ADD `cascading_updated_at` integer DEFAULT 0 NOT NULL;
UPDATE `instructions` SET `cascading_updated_at` = `updated_at`;