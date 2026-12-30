-- void:allow-destructive
-- Rebuilding a table resets its AUTOINCREMENT counter to max(id); the old code deleted
-- weighments, so keep each counter and restore it at the end: ids are never reused.
CREATE TABLE `_stage_seq` AS SELECT replace(name, 'changelogs', 'changes') AS name, seq FROM sqlite_sequence WHERE name IN ('automatic_weighments', 'automatic_changelogs', 'manual_changelogs');--> statement-breakpoint
CREATE TABLE `_stage_automatic_changes` AS SELECT "id", "entry_id", "weighment_id", "action", "entry_type", "old_vehicle_number", "new_vehicle_number", "reason", "actor_id", "created_at" FROM `automatic_changelogs`;--> statement-breakpoint
DROP TABLE `automatic_changelogs`;--> statement-breakpoint
CREATE TABLE `_stage_manual_changes` AS SELECT "id", "entry_id", "weighment_id", "action", "entry_type", "old_vehicle_number", "new_vehicle_number", "reason", "actor_id", "created_at" FROM `manual_changelogs`;--> statement-breakpoint
DROP TABLE `manual_changelogs`;--> statement-breakpoint
CREATE TABLE `__new_automatic_weighments` (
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
	CONSTRAINT "automatic_weighments_distinct_entries_check" CHECK("__new_automatic_weighments"."in_entry_id" <> "__new_automatic_weighments"."out_entry_id"),
	CONSTRAINT "automatic_weighments_gross_check" CHECK(typeof("__new_automatic_weighments"."gross") = 'integer' AND "__new_automatic_weighments"."gross" > 0),
	CONSTRAINT "automatic_weighments_tare_check" CHECK(typeof("__new_automatic_weighments"."tare") = 'integer' AND "__new_automatic_weighments"."tare" > 0),
	CONSTRAINT "automatic_weighments_gross_tare_check" CHECK("__new_automatic_weighments"."gross" >= "__new_automatic_weighments"."tare"),
	CONSTRAINT "automatic_weighments_type_check" CHECK("__new_automatic_weighments"."type" IN ('inbound', 'outbound', 'void', 'split'))
);--> statement-breakpoint
INSERT INTO `__new_automatic_weighments`("id", "in_entry_id", "out_entry_id", "gross", "tare", "type", "created_at", "updated_at") SELECT "id", "in_entry_id", "out_entry_id", "gross", "tare", "type", "created_at", "updated_at" FROM `automatic_weighments`;--> statement-breakpoint
DROP TABLE `automatic_weighments`;--> statement-breakpoint
ALTER TABLE `__new_automatic_weighments` RENAME TO `automatic_weighments`;--> statement-breakpoint
CREATE UNIQUE INDEX `automatic_weighments_in_entry_id_unique` ON `automatic_weighments` (`in_entry_id`) WHERE "automatic_weighments"."type" <> 'split';--> statement-breakpoint
CREATE UNIQUE INDEX `automatic_weighments_out_entry_id_unique` ON `automatic_weighments` (`out_entry_id`) WHERE "automatic_weighments"."type" <> 'split';--> statement-breakpoint
CREATE INDEX `automatic_weighments_created_at_idx` ON `automatic_weighments` (`created_at`);--> statement-breakpoint
CREATE TABLE `automatic_changes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entry_id` integer NOT NULL,
	`weighment_id` integer,
	`new_weighment_id` integer,
	`action` text NOT NULL,
	`entry_type` text NOT NULL,
	`old_vehicle_number` text,
	`new_vehicle_number` text,
	`reason` text NOT NULL,
	`actor_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`entry_id`) REFERENCES `automatic_entries`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`weighment_id`) REFERENCES `automatic_weighments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`new_weighment_id`) REFERENCES `automatic_weighments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "automatic_changes_action_check" CHECK("automatic_changes"."action" IN ('void', 'plate_correction', 'split')),
	CONSTRAINT "automatic_changes_entry_type_check" CHECK("automatic_changes"."entry_type" IN ('in', 'out', 'void')),
	CONSTRAINT "automatic_changes_reason_check" CHECK(length(trim("automatic_changes"."reason")) BETWEEN 5 AND 500),
	CONSTRAINT "automatic_changes_plates_check" CHECK(("automatic_changes"."action" = 'plate_correction') = ("automatic_changes"."old_vehicle_number" IS NOT NULL AND "automatic_changes"."new_vehicle_number" IS NOT NULL) AND ("automatic_changes"."old_vehicle_number" IS NULL) = ("automatic_changes"."new_vehicle_number" IS NULL)),
	CONSTRAINT "automatic_changes_split_check" CHECK("automatic_changes"."action" <> 'split' OR "automatic_changes"."weighment_id" IS NOT NULL)
);--> statement-breakpoint
INSERT INTO `automatic_changes`("id", "entry_id", "weighment_id", "new_weighment_id", "action", "entry_type", "old_vehicle_number", "new_vehicle_number", "reason", "actor_id", "created_at") SELECT "id", "entry_id", CASE WHEN "weighment_id" IN (SELECT "id" FROM "automatic_weighments") THEN "weighment_id" ELSE NULL END, NULL, "action", "entry_type", "old_vehicle_number", "new_vehicle_number", "reason", "actor_id", "created_at" FROM `_stage_automatic_changes`;--> statement-breakpoint
DROP TABLE `_stage_automatic_changes`;--> statement-breakpoint
CREATE INDEX `automatic_changes_entry_id_idx` ON `automatic_changes` (`entry_id`);--> statement-breakpoint
CREATE INDEX `automatic_changes_actor_id_idx` ON `automatic_changes` (`actor_id`);--> statement-breakpoint
CREATE INDEX `automatic_changes_weighment_id_idx` ON `automatic_changes` (`weighment_id`) WHERE "automatic_changes"."weighment_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `automatic_changes_new_weighment_id_idx` ON `automatic_changes` (`new_weighment_id`) WHERE "automatic_changes"."new_weighment_id" IS NOT NULL;--> statement-breakpoint
CREATE TABLE `manual_changes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entry_id` integer NOT NULL,
	`weighment_id` integer,
	`new_weighment_id` integer,
	`action` text NOT NULL,
	`entry_type` text NOT NULL,
	`old_vehicle_number` text,
	`new_vehicle_number` text,
	`reason` text NOT NULL,
	`actor_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`entry_id`) REFERENCES `manual_entries`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`weighment_id`) REFERENCES `manual_weighments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`new_weighment_id`) REFERENCES `manual_weighments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "manual_changes_action_check" CHECK("manual_changes"."action" IN ('void', 'plate_correction')),
	CONSTRAINT "manual_changes_entry_type_check" CHECK("manual_changes"."entry_type" IN ('in', 'out', 'void')),
	CONSTRAINT "manual_changes_reason_check" CHECK(length(trim("manual_changes"."reason")) BETWEEN 5 AND 500),
	CONSTRAINT "manual_changes_plates_check" CHECK(("manual_changes"."action" = 'plate_correction') = ("manual_changes"."old_vehicle_number" IS NOT NULL AND "manual_changes"."new_vehicle_number" IS NOT NULL) AND ("manual_changes"."old_vehicle_number" IS NULL) = ("manual_changes"."new_vehicle_number" IS NULL))
);--> statement-breakpoint
INSERT INTO `manual_changes`("id", "entry_id", "weighment_id", "new_weighment_id", "action", "entry_type", "old_vehicle_number", "new_vehicle_number", "reason", "actor_id", "created_at") SELECT "id", "entry_id", CASE WHEN "weighment_id" IN (SELECT "id" FROM "manual_weighments") THEN "weighment_id" ELSE NULL END, NULL, "action", "entry_type", "old_vehicle_number", "new_vehicle_number", "reason", "actor_id", "created_at" FROM `_stage_manual_changes`;--> statement-breakpoint
DROP TABLE `_stage_manual_changes`;--> statement-breakpoint
CREATE INDEX `manual_changes_entry_id_idx` ON `manual_changes` (`entry_id`);--> statement-breakpoint
CREATE INDEX `manual_changes_actor_id_idx` ON `manual_changes` (`actor_id`);--> statement-breakpoint
CREATE INDEX `manual_changes_weighment_id_idx` ON `manual_changes` (`weighment_id`) WHERE "manual_changes"."weighment_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `manual_changes_new_weighment_id_idx` ON `manual_changes` (`new_weighment_id`) WHERE "manual_changes"."new_weighment_id" IS NOT NULL;--> statement-breakpoint
DELETE FROM sqlite_sequence WHERE name IN (SELECT name FROM `_stage_seq`);--> statement-breakpoint
INSERT INTO sqlite_sequence (name, seq) SELECT name, seq FROM `_stage_seq`;--> statement-breakpoint
DROP TABLE `_stage_seq`;
