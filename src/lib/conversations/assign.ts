import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/auth/session";

export async function assignConversation(params: {
  conversationId: number;
  targetUserId: number | null;
  performedBy: SessionPayload;
  note?: string;
  handedOff?: boolean;
}) {
  const conv = await prisma.conversation.findUnique({
    where: { id: params.conversationId },
  });
  if (!conv) throw new Error("Conversación no encontrada");

  const fromUserId = conv.assignedUserId;
  const updates: {
    assignedUserId: number | null;
    assignedAt: Date | null;
    assignedByUserId: number | null;
    handedOff?: boolean;
    agentStatus?: "ON" | "OFF";
  } = {
    assignedUserId: params.targetUserId,
    assignedAt: params.targetUserId ? new Date() : null,
    assignedByUserId: params.targetUserId ? params.performedBy.userId : null,
  };

  if (params.targetUserId === null) {
    updates.handedOff = false;
  } else if (params.handedOff !== undefined) {
    updates.handedOff = params.handedOff;
    if (params.handedOff) updates.agentStatus = "OFF";
  } else {
    updates.handedOff = true;
    updates.agentStatus = "OFF";
  }

  await prisma.$transaction([
    prisma.conversation.update({
      where: { id: params.conversationId },
      data: updates,
    }),
    prisma.conversationAssignmentHistory.create({
      data: {
        conversationId: params.conversationId,
        fromUserId,
        toUserId: params.targetUserId,
        performedByUserId: params.performedBy.userId,
        note: params.note || null,
      },
    }),
  ]);

  return prisma.conversation.findUnique({
    where: { id: params.conversationId },
    include: {
      persona: true,
      channel: true,
      bot: true,
      assignedUser: { select: { id: true, nombre: true, email: true } },
    },
  });
}
