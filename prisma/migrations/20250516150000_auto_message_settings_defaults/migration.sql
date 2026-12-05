-- Seguimiento: requireAgentOn por defecto off; rellenar timestamps desde mensajes
ALTER TABLE `AutoMessageSettings` MODIFY `requireAgentOn` BOOLEAN NOT NULL DEFAULT false;

UPDATE `AutoMessageSettings` SET `requireAgentOn` = false WHERE `id` = 1;

UPDATE `Conversation` c
SET
  `lastInboundAt` = (
    SELECT MAX(m.`sentAt`)
    FROM `Message` m
    WHERE m.`conversationId` = c.`id` AND m.`direction` = 'inbound'
  ),
  `lastOutboundAt` = (
    SELECT MAX(m.`sentAt`)
    FROM `Message` m
    WHERE m.`conversationId` = c.`id` AND m.`direction` = 'outbound'
  )
WHERE c.`status` = 'open'
  AND (c.`lastInboundAt` IS NULL OR c.`lastOutboundAt` IS NULL);
