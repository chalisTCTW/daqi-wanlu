ALTER TABLE `game_saves` MODIFY COLUMN `gameData` mediumtext NOT NULL;--> statement-breakpoint
ALTER TABLE `game_saves` ADD `isAutoSave` boolean DEFAULT false NOT NULL;