import { prisma } from "@/lib/prisma";
import {
  getConversationMessageState,
  persistConversationMessageState,
} from "./conversation-state";

/** Sincroniza timestamps en todas las conversaciones abiertas desde mensajes */
export async function syncAllOpenConversationMessageTimes(): Promise<number> {
  const open = await prisma.conversation.findMany({
    where: { status: "open" },
    select: { id: true },
  });

  for (const { id } of open) {
    const state = await getConversationMessageState(id);
    await persistConversationMessageState(id, state);
  }
  return open.length;
}

export async function syncConversationMessageTimes(conversationId: number) {
  const state = await getConversationMessageState(conversationId);
  await persistConversationMessageState(conversationId, state);
}

export async function isWaitingForLeadReply(conversationId: number): Promise<boolean> {
  const state = await getConversationMessageState(conversationId);
  return state.waitingForLeadReply;
}
