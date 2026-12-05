-- AlterTable
ALTER TABLE `Bot` ADD COLUMN `catalogUrl` VARCHAR(500) NULL,
    ADD COLUMN `catalogText` LONGTEXT NULL,
    ADD COLUMN `catalogSyncedAt` DATETIME(3) NULL;
