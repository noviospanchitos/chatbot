import { prisma } from "@/lib/prisma";
import type { MessageDirection } from "@prisma/client";

export type ConversationMessageState = {
  lastInboundAt: Date | null;
  lastOutboundAt: Date | null;
  lastMessageDirection: MessageDirection | null;
  waitingForLeadReply: boolean;
};

/** Estado real desde la tabla Message (fuente de verdad para el cron) */
export async function getConversationMessageState(
  conversationId: number
): Promise<ConversationMessageState> {
  const [lastInbound, lastOutbound, lastMsg] = await Promise.all([
    prisma.message.findFirst({
      where: { conversationId, direction: "inbound" },
      orderBy: { sentAt: "desc" },
      select: { sentAt: true },
    }),
    prisma.message.findFirst({
      where: { conversationId, direction: "outbound" },
      orderBy: { sentAt: "desc" },
      select: { sentAt: true },
    }),
    prisma.message.findFirst({
      where: { conversationId },
      orderBy: { sentAt: "desc" },
      select: { direction: true, sentAt: true },
    }),
  ]);

  const lastInboundAt = lastInbound?.sentAt ?? null;
  const lastOutboundAt = lastOutbound?.sentAt ?? null;
  const lastMessageDirection = lastMsg?.direction ?? null;

  let waitingForLeadReply = false;
  if (lastOutboundAt) {
    if (!lastInboundAt) {
      waitingForLeadReply = true;
    } else if (lastOutboundAt > lastInboundAt) {
      waitingForLeadReply = true;
    } else if (lastOutboundAt.getTime() === lastInboundAt.getTime()) {
      waitingForLeadReply = lastMessageDirection === "outbound";
    }
  }

  return {
    lastInboundAt,
    lastOutboundAt,
    lastMessageDirection,
    waitingForLeadReply,
  };
}

export async function persistConversationMessageState(
  conversationId: number,
  state: ConversationMessageState
) {
  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      lastInboundAt: state.lastInboundAt,
      lastOutboundAt: state.lastOutboundAt,
    },
  });
}
