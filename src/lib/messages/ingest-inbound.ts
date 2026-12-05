import { prisma } from "@/lib/prisma";
import type { ParsedKapsoMessage } from "@/lib/kapso/parse-webhook";
import {
  findOrCreatePersona,
  getChannelByKapsoPhoneId,
  resolveOpenConversation,
} from "@/lib/conversations/resolve";
import { tryBotReply } from "@/lib/bots/reply";

export async function ingestInboundKapsoMessage(parsed: ParsedKapsoMessage) {
  if (!parsed.phoneNumberId || !parsed.pacientePhone) {
    return { ok: false, reason: "missing_phone" as const };
  }

  if (parsed.wamid) {
    const dup = await prisma.message.findUnique({
      where: { kapsoWamid: parsed.wamid },
    });
    if (dup) return { ok: true, duplicate: true, conversationId: dup.conversationId };
  }

  const channel = await getChannelByKapsoPhoneId(parsed.phoneNumberId);
  if (!channel) return { ok: false, reason: "unknown_channel" as const };

  const persona = await findOrCreatePersona(parsed.pacientePhone);
  const conversation = await resolveOpenConversation({
    personaId: persona.id,
    channelId: channel.id,
    createIfMissing: true,
  });
  if (!conversation) return { ok: false, reason: "no_conversation" as const };

  const body =
    parsed.text ||
    (parsed.transcript ? `[Audio] ${parsed.transcript}` : null) ||
    (parsed.mediaUrl ? `[${parsed.type}]` : null);

  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      direction: "inbound",
      senderType: "persona",
      type: parsed.type,
      body,
      mediaUrl: parsed.mediaUrl,
      transcript: parsed.transcript,
      kapsoWamid: parsed.wamid,
      sentAt: parsed.timestamp,
      metadata: parsed.raw as object,
    },
  });

  await prisma.$transaction([
    prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        lastMessageText: body?.slice(0, 500) || null,
        lastMessageAt: parsed.timestamp,
        lastInboundAt: parsed.timestamp,
      },
    }),
    prisma.autoMessageDelivery.deleteMany({
      where: { conversationId: conversation.id },
    }),
  ]);

  if (conversation.agentStatus === "ON") {
    await tryBotReply(conversation.id).catch((e) => {
      console.error("[bot-reply]", e);
    });
  }

  const { syncConversationMessageTimes } = await import("@/lib/auto-messages/sync-message-times");
  await syncConversationMessageTimes(conversation.id).catch(() => {});

  return { ok: true, conversationId: conversation.id, duplicate: false };
}
