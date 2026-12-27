CREATE TABLE `netlab_spaces` (
	`room` text PRIMARY KEY NOT NULL,
	`rev` integer NOT NULL,
	`cipher` text NOT NULL,
	`created` integer NOT NULL,
	`modified` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `netlab_created` ON `netlab_spaces` (`created`);