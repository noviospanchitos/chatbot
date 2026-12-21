import { zernioPost } from "./client";

type SendResponse = { success?: boolean; data?: { messageId?: string } };

/**
 * Zernio manda mensajes dentro de una conversación (no a un número suelto).
 * `messageId` es el id de WhatsApp (wamid), el mismo que llega en los webhooks.
 */
async function send(conversationId: string, body: Record<string, unknown>) {
  const raw = await zernioPost<SendResponse>(
    `/inbox/conversations/${encodeURIComponent(conversationId)}/messages`,
    body
  );
  const wamid = raw.data?.messageId;
  return { wamid: wamid ? String(wamid) : null, raw };
}

export function sendZernioTextMessage(params: {
  accountId: string;
  conversationId: string;
  text: string;
}) {
  return send(params.conversationId, { accountId: params.accountId, message: params.text });
}

export function sendZernioImageMessage(params: {
  accountId: string;
  conversationId: string;
  imageUrl: string;
  caption?: string;
}) {
  return send(params.conversationId, {
    accountId: params.accountId,
    attachmentUrl: params.imageUrl,
    attachmentType: "image",
    ...(params.caption ? { message: params.caption } : {}),
  });
}
