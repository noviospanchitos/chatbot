-- Zernio identifica cada conversación con su propio id; lo guardamos para poder responder.
-- Columna nueva y opcional: no toca datos existentes.
ALTER TABLE `Conversation` ADD COLUMN `zernioConversationId` VARCHAR(255) NULL;
CREATE INDEX `Conversation_zernioConversationId_idx` ON `Conversation`(`zernioConversationId`);
