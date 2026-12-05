-- AlterTable
ALTER TABLE `Conversation` ADD COLUMN `lastInboundAt` DATETIME(3) NULL,
    ADD COLUMN `lastOutboundAt` DATETIME(3) NULL;

-- CreateIndex
CREATE INDEX `Conversation_status_lastInboundAt_lastOutboundAt_idx` ON `Conversation`(`status`, `lastInboundAt`, `lastOutboundAt`);

-- CreateTable
CREATE TABLE `AutoMessageSettings` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `cronIntervalMinutes` INTEGER NOT NULL DEFAULT 15,
    `pauseOnHandoff` BOOLEAN NOT NULL DEFAULT true,
    `requireAgentOn` BOOLEAN NOT NULL DEFAULT true,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `AutoMessageSettings` (`id`, `enabled`, `cronIntervalMinutes`, `pauseOnHandoff`, `requireAgentOn`, `updatedAt`)
VALUES (1, false, 15, true, true, CURRENT_TIMESTAMP(3));

-- CreateTable
CREATE TABLE `LeadGroup` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(160) NOT NULL,
    `descripcion` TEXT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `defaultBotId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeadGroupMember` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `leadGroupId` INTEGER NOT NULL,
    `personaId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `LeadGroupMember_leadGroupId_personaId_key`(`leadGroupId`, `personaId`),
    INDEX `LeadGroupMember_personaId_idx`(`personaId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AutoMessageRule` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(160) NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `orden` INTEGER NOT NULL DEFAULT 1,
    `scope` ENUM('global', 'group') NOT NULL,
    `leadGroupId` INTEGER NULL,
    `channelId` INTEGER NULL,
    `delayMinutes` INTEGER NOT NULL,
    `contentMode` ENUM('template', 'ai') NOT NULL,
    `messageTemplate` TEXT NULL,
    `aiPromptAddon` TEXT NULL,
    `botId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `AutoMessageRule_activo_scope_orden_idx`(`activo`, `scope`, `orden`),
    INDEX `AutoMessageRule_leadGroupId_idx`(`leadGroupId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AutoMessageDelivery` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `conversationId` INTEGER NOT NULL,
    `ruleId` INTEGER NOT NULL,
    `sentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `AutoMessageDelivery_conversationId_ruleId_key`(`conversationId`, `ruleId`),
    INDEX `AutoMessageDelivery_conversationId_idx`(`conversationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `LeadGroup` ADD CONSTRAINT `LeadGroup_defaultBotId_fkey` FOREIGN KEY (`defaultBotId`) REFERENCES `Bot`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadGroupMember` ADD CONSTRAINT `LeadGroupMember_leadGroupId_fkey` FOREIGN KEY (`leadGroupId`) REFERENCES `LeadGroup`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadGroupMember` ADD CONSTRAINT `LeadGroupMember_personaId_fkey` FOREIGN KEY (`personaId`) REFERENCES `Persona`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AutoMessageRule` ADD CONSTRAINT `AutoMessageRule_leadGroupId_fkey` FOREIGN KEY (`leadGroupId`) REFERENCES `LeadGroup`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AutoMessageRule` ADD CONSTRAINT `AutoMessageRule_channelId_fkey` FOREIGN KEY (`channelId`) REFERENCES `Channel`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AutoMessageRule` ADD CONSTRAINT `AutoMessageRule_botId_fkey` FOREIGN KEY (`botId`) REFERENCES `Bot`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AutoMessageDelivery` ADD CONSTRAINT `AutoMessageDelivery_conversationId_fkey` FOREIGN KEY (`conversationId`) REFERENCES `Conversation`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AutoMessageDelivery` ADD CONSTRAINT `AutoMessageDelivery_ruleId_fkey` FOREIGN KEY (`ruleId`) REFERENCES `AutoMessageRule`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
