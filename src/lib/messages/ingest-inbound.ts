import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ParsedKapsoMessage } from "@/lib/kapso/parse-webhook";
import {
  findOrCreatePersona,
  getChannelByKapsoPhoneId,
  resolveOpenConversation,
} from "@/lib/conversations/resolve";
import { tryBotReply } from "@/lib/bots/reply";

/** Sirve para Kapso y para Zernio: Zernio además trae el id de su conversación. */
export async function ingestInboundKapsoMessage(
  parsed: ParsedKapsoMessage & { zernioConversationId?: string | null },
  options: { replyInBackground?: boolean } = {}
) {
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

  // Guardamos el id de Zernio para poder responder en esa conversación
  if (parsed.zernioConversationId && conversation.zernioConversationId !== parsed.zernioConversationId) {
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { zernioConversationId: parsed.zernioConversationId },
    });
  }

  try {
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
  } catch (e) {
    // Dos entregas del mismo mensaje al mismo tiempo: la base de datos frena la segunda
    // (kapsoWamid es único). Se trata como duplicado y el bot no responde dos veces.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: true, duplicate: true, conversationId: conversation.id };
    }
    throw e;
  }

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
    const reply = () =>
      tryBotReply(conversation.id).catch((e) => {
        console.error("[bot-reply]", e);
      });
    // Zernio: el mensaje ya quedó guardado; la respuesta de la IA (lenta) va en segundo plano
    if (options.replyInBackground) setImmediate(reply);
    else await reply();
  }

  const { syncConversationMessageTimes } = await import("@/lib/auto-messages/sync-message-times");
  await syncConversationMessageTimes(conversation.id).catch((e) => {
    console.error(`[ingest] conv=${conversation.id} no se pudieron sincronizar los tiempos:`, e);
  });

  return { ok: true, conversationId: conversation.id, duplicate: false };
}
