import { prisma } from "@/lib/prisma";
import { pickBotForChannel } from "@/lib/bots/pick-bot";
import { agentStatusForBot } from "@/lib/conversations/agent-status";
import { normalizePhone } from "@/lib/phone";
import type { Conversation, Persona } from "@prisma/client";

export async function findOrCreatePersona(telefono: string): Promise<Persona> {
  const normalized = normalizePhone(telefono);
  if (!normalized) throw new Error("Teléfono inválido");

  const existing = await prisma.persona.findFirst({
    where: { telefono: normalized, estado: "ACTIVO" },
  });
  if (existing) return existing;

  return prisma.persona.create({
    data: { telefono: normalized, estado: "ACTIVO" },
  });
}

export async function resolveOpenConversation(params: {
  personaId: number;
  channelId: number;
  createIfMissing?: boolean;
}): Promise<Conversation | null> {
  const open = await prisma.conversation.findFirst({
    where: {
      personaId: params.personaId,
      channelId: params.channelId,
      status: "open",
    },
    orderBy: { lastMessageAt: "desc" },
  });

  if (open) return open;
  if (!params.createIfMissing) return null;

  const botId = await pickBotForChannel(params.channelId);
  const bot = await prisma.bot.findUniqueOrThrow({ where: { id: botId } });

  return prisma.conversation.create({
    data: {
      personaId: params.personaId,
      channelId: params.channelId,
      botId,
      botAssignmentSource: "auto",
      status: "open",
      agentStatus: agentStatusForBot(bot),
    },
  });
}

export async function getChannelByKapsoPhoneId(
  kapsoPhoneNumberId: string
) {
  return prisma.channel.findFirst({
    where: { kapsoPhoneNumberId, activo: true },
  });
}
