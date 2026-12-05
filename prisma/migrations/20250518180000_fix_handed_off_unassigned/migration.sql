-- Conversaciones sin asignar no deben quedar en handedOff
UPDATE `Conversation`
SET `handedOff` = false
WHERE `assignedUserId` IS NULL AND `handedOff` = true;
