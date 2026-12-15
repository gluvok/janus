CREATE TABLE `batch_guards` (
	`ok` integer NOT NULL,
	CONSTRAINT "batch_guards_stale" CHECK("batch_guards"."ok" = 1)
);
