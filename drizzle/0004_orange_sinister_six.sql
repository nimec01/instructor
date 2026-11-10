CREATE TABLE `auth_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`self_registration_enabled` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER `restrict_self_registration`
BEFORE INSERT ON `user`
WHEN COALESCE(
	(SELECT `self_registration_enabled` FROM `auth_settings` WHERE `id` = 'instance'),
	0
) = 0
AND EXISTS (SELECT 1 FROM `user`)
BEGIN
	SELECT RAISE(ABORT, 'SELF_REGISTRATION_DISABLED');
END;
