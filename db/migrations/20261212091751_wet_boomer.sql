CREATE TABLE `centers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`factory_id` integer NOT NULL,
	`name` text NOT NULL,
	`api_key_hash` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`factory_id`) REFERENCES `factories`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "centers_name_check" CHECK(length(trim("centers"."name")) BETWEEN 3 AND 50),
	CONSTRAINT "centers_api_key_hash_check" CHECK(length("centers"."api_key_hash") = 64 AND "centers"."api_key_hash" NOT GLOB '*[^0-9a-f]*')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `centers_api_key_hash_unique` ON `centers` (`api_key_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `centers_factory_id_name_unique` ON `centers` (`factory_id`,`name`);--> statement-breakpoint
CREATE TABLE `factories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`receipt_images_per_row` integer DEFAULT 2 NOT NULL,
	`api_key_hash` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "factories_name_check" CHECK(length(trim("factories"."name")) BETWEEN 3 AND 50),
	CONSTRAINT "factories_receipt_images_per_row_check" CHECK(typeof("factories"."receipt_images_per_row") = 'integer' AND "factories"."receipt_images_per_row" BETWEEN 1 AND 2),
	CONSTRAINT "factories_api_key_hash_check" CHECK(length("factories"."api_key_hash") = 64 AND "factories"."api_key_hash" NOT GLOB '*[^0-9a-f]*')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `factories_api_key_hash_unique` ON `factories` (`api_key_hash`);--> statement-breakpoint
CREATE TABLE `support_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_by` text NOT NULL,
	`message` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "support_requests_message_check" CHECK(length(trim("support_requests"."message")) BETWEEN 1 AND 2000)
);
--> statement-breakpoint
CREATE INDEX `support_requests_created_by_idx` ON `support_requests` (`created_by`);--> statement-breakpoint
CREATE INDEX `support_requests_created_at_idx` ON `support_requests` (`created_at`);--> statement-breakpoint
CREATE TABLE `automatic_changelogs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entry_id` integer NOT NULL,
	`weighment_id` integer,
	`action` text NOT NULL,
	`entry_type` text NOT NULL,
	`old_vehicle_number` text,
	`new_vehicle_number` text,
	`reason` text NOT NULL,
	`actor_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`entry_id`) REFERENCES `automatic_entries`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "automatic_changelogs_action_check" CHECK("automatic_changelogs"."action" IN ('void', 'plate_correction')),
	CONSTRAINT "automatic_changelogs_entry_type_check" CHECK("automatic_changelogs"."entry_type" IN ('in', 'out', 'void')),
	CONSTRAINT "automatic_changelogs_reason_check" CHECK(length(trim("automatic_changelogs"."reason")) BETWEEN 5 AND 500),
	CONSTRAINT "automatic_changelogs_plates_check" CHECK(("automatic_changelogs"."action" = 'plate_correction') = ("automatic_changelogs"."old_vehicle_number" IS NOT NULL AND "automatic_changelogs"."new_vehicle_number" IS NOT NULL) AND ("automatic_changelogs"."old_vehicle_number" IS NULL) = ("automatic_changelogs"."new_vehicle_number" IS NULL))
);
--> statement-breakpoint
CREATE INDEX `automatic_changelogs_entry_id_idx` ON `automatic_changelogs` (`entry_id`);--> statement-breakpoint
CREATE INDEX `automatic_changelogs_actor_id_idx` ON `automatic_changelogs` (`actor_id`);--> statement-breakpoint
CREATE TABLE `automatic_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`center_id` integer NOT NULL,
	`vehicle_number` text DEFAULT 'NO_PLATE_DETECTED' NOT NULL,
	`weight` integer NOT NULL,
	`type` text DEFAULT 'in' NOT NULL,
	`images` text DEFAULT '[]' NOT NULL,
	`idempotency_key` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`center_id`) REFERENCES `centers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "automatic_entries_vehicle_number_check" CHECK("automatic_entries"."vehicle_number" = 'NO_PLATE_DETECTED' OR length(trim("automatic_entries"."vehicle_number")) BETWEEN 8 AND 11),
	CONSTRAINT "automatic_entries_weight_check" CHECK(typeof("automatic_entries"."weight") = 'integer' AND "automatic_entries"."weight" > 0),
	CONSTRAINT "automatic_entries_type_check" CHECK("automatic_entries"."type" IN ('in', 'out', 'void')),
	CONSTRAINT "automatic_entries_images_check" CHECK(json_valid("automatic_entries"."images") AND json_type("automatic_entries"."images") = 'array'),
	CONSTRAINT "automatic_entries_idempotency_key_check" CHECK(length("automatic_entries"."idempotency_key") = 36 AND "automatic_entries"."idempotency_key" = lower("automatic_entries"."idempotency_key") AND substr("automatic_entries"."idempotency_key", 15, 1) = '7')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `automatic_entries_idempotency_key_unique` ON `automatic_entries` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `automatic_entries_center_id_created_at_idx` ON `automatic_entries` (`center_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `automatic_entries_vehicle_number_idx` ON `automatic_entries` (`vehicle_number`);--> statement-breakpoint
CREATE TABLE `automatic_weighments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`in_entry_id` integer NOT NULL,
	`out_entry_id` integer NOT NULL,
	`gross` integer NOT NULL,
	`tare` integer NOT NULL,
	`net` integer GENERATED ALWAYS AS (gross - tare) STORED,
	`type` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`in_entry_id`) REFERENCES `automatic_entries`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`out_entry_id`) REFERENCES `automatic_entries`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "automatic_weighments_distinct_entries_check" CHECK("automatic_weighments"."in_entry_id" <> "automatic_weighments"."out_entry_id"),
	CONSTRAINT "automatic_weighments_gross_check" CHECK(typeof("automatic_weighments"."gross") = 'integer' AND "automatic_weighments"."gross" > 0),
	CONSTRAINT "automatic_weighments_tare_check" CHECK(typeof("automatic_weighments"."tare") = 'integer' AND "automatic_weighments"."tare" > 0),
	CONSTRAINT "automatic_weighments_gross_tare_check" CHECK("automatic_weighments"."gross" >= "automatic_weighments"."tare"),
	CONSTRAINT "automatic_weighments_type_check" CHECK("automatic_weighments"."type" IN ('inbound', 'outbound', 'void'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `automatic_weighments_in_entry_id_unique` ON `automatic_weighments` (`in_entry_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `automatic_weighments_out_entry_id_unique` ON `automatic_weighments` (`out_entry_id`);--> statement-breakpoint
CREATE INDEX `automatic_weighments_created_at_idx` ON `automatic_weighments` (`created_at`);--> statement-breakpoint
CREATE TABLE `manual_changelogs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entry_id` integer NOT NULL,
	`weighment_id` integer,
	`action` text NOT NULL,
	`entry_type` text NOT NULL,
	`old_vehicle_number` text,
	`new_vehicle_number` text,
	`reason` text NOT NULL,
	`actor_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`entry_id`) REFERENCES `manual_entries`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "manual_changelogs_action_check" CHECK("manual_changelogs"."action" IN ('void', 'plate_correction')),
	CONSTRAINT "manual_changelogs_entry_type_check" CHECK("manual_changelogs"."entry_type" IN ('in', 'out', 'void')),
	CONSTRAINT "manual_changelogs_reason_check" CHECK(length(trim("manual_changelogs"."reason")) BETWEEN 5 AND 500),
	CONSTRAINT "manual_changelogs_plates_check" CHECK(("manual_changelogs"."action" = 'plate_correction') = ("manual_changelogs"."old_vehicle_number" IS NOT NULL AND "manual_changelogs"."new_vehicle_number" IS NOT NULL) AND ("manual_changelogs"."old_vehicle_number" IS NULL) = ("manual_changelogs"."new_vehicle_number" IS NULL))
);
--> statement-breakpoint
CREATE INDEX `manual_changelogs_entry_id_idx` ON `manual_changelogs` (`entry_id`);--> statement-breakpoint
CREATE INDEX `manual_changelogs_actor_id_idx` ON `manual_changelogs` (`actor_id`);--> statement-breakpoint
CREATE TABLE `manual_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`center_id` integer NOT NULL,
	`creator_id` text NOT NULL,
	`vehicle_number` text NOT NULL,
	`weight` integer NOT NULL,
	`type` text DEFAULT 'in' NOT NULL,
	`images` text DEFAULT '[]' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`center_id`) REFERENCES `centers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`creator_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "manual_entries_vehicle_number_check" CHECK(length(trim("manual_entries"."vehicle_number")) BETWEEN 8 AND 11),
	CONSTRAINT "manual_entries_weight_check" CHECK(typeof("manual_entries"."weight") = 'integer' AND "manual_entries"."weight" > 0),
	CONSTRAINT "manual_entries_type_check" CHECK("manual_entries"."type" IN ('in', 'out', 'void')),
	CONSTRAINT "manual_entries_images_check" CHECK(json_valid("manual_entries"."images") AND json_type("manual_entries"."images") = 'array')
);
--> statement-breakpoint
CREATE INDEX `manual_entries_center_id_created_at_idx` ON `manual_entries` (`center_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `manual_entries_creator_id_idx` ON `manual_entries` (`creator_id`);--> statement-breakpoint
CREATE INDEX `manual_entries_vehicle_number_idx` ON `manual_entries` (`vehicle_number`);--> statement-breakpoint
CREATE TABLE `manual_weighments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`in_entry_id` integer NOT NULL,
	`out_entry_id` integer NOT NULL,
	`gross` integer NOT NULL,
	`tare` integer NOT NULL,
	`net` integer GENERATED ALWAYS AS (gross - tare) STORED,
	`type` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`in_entry_id`) REFERENCES `manual_entries`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`out_entry_id`) REFERENCES `manual_entries`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "manual_weighments_distinct_entries_check" CHECK("manual_weighments"."in_entry_id" <> "manual_weighments"."out_entry_id"),
	CONSTRAINT "manual_weighments_gross_check" CHECK(typeof("manual_weighments"."gross") = 'integer' AND "manual_weighments"."gross" > 0),
	CONSTRAINT "manual_weighments_tare_check" CHECK(typeof("manual_weighments"."tare") = 'integer' AND "manual_weighments"."tare" > 0),
	CONSTRAINT "manual_weighments_gross_tare_check" CHECK("manual_weighments"."gross" >= "manual_weighments"."tare"),
	CONSTRAINT "manual_weighments_type_check" CHECK("manual_weighments"."type" IN ('inbound', 'outbound', 'void'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `manual_weighments_in_entry_id_unique` ON `manual_weighments` (`in_entry_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `manual_weighments_out_entry_id_unique` ON `manual_weighments` (`out_entry_id`);--> statement-breakpoint
CREATE INDEX `manual_weighments_created_at_idx` ON `manual_weighments` (`created_at`);--> statement-breakpoint
CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`accountId` text NOT NULL,
	`providerId` text NOT NULL,
	`userId` text NOT NULL,
	`accessToken` text,
	`refreshToken` text,
	`idToken` text,
	`accessTokenExpiresAt` integer,
	`refreshTokenExpiresAt` integer,
	`scope` text,
	`password` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`userId`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expiresAt` integer NOT NULL,
	`token` text NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`ipAddress` text,
	`userAgent` text,
	`userId` text NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`userId`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`emailVerified` integer NOT NULL,
	`image` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`username` text,
	`displayUsername` text,
	`role` text NOT NULL,
	`factoryId` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `user_username_unique` ON `user` (`username`);--> statement-breakpoint
CREATE INDEX `user_factoryId_idx` ON `user` (`factoryId`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expiresAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);