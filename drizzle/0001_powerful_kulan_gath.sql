CREATE TABLE `game_saves` (
	`id` int AUTO_INCREMENT NOT NULL,
	`playerId` int NOT NULL,
	`saveName` varchar(64) NOT NULL,
	`era` varchar(32) NOT NULL DEFAULT '天命青龍',
	`factionId` varchar(32) NOT NULL,
	`gameData` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `game_saves_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `players` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nickname` varchar(32) NOT NULL,
	`passwordHash` varchar(256) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `players_id` PRIMARY KEY(`id`),
	CONSTRAINT `players_nickname_unique` UNIQUE(`nickname`)
);
