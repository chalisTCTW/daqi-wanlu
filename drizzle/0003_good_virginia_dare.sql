CREATE TABLE `player_codex_progress` (
	`id` int AUTO_INCREMENT NOT NULL,
	`playerId` int NOT NULL,
	`codexData` mediumtext NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `player_codex_progress_id` PRIMARY KEY(`id`),
	CONSTRAINT `player_codex_progress_playerId_unique` UNIQUE(`playerId`)
);
