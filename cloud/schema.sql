CREATE TABLE `netlab_spaces` (
	`room` text PRIMARY KEY NOT NULL,
	`rev` integer NOT NULL,
	`cipher` text NOT NULL,
	`created` integer NOT NULL,
	`modified` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `netlab_created` ON `netlab_spaces` (`created`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `netlab_idle` ON `netlab_spaces` (`modified`, `room`);
