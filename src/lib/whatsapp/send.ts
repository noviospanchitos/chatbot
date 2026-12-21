import { sendKapsoImageMessage, sendKapsoTextMessage } from "@/lib/kapso/send-message";
import { sendZernioImageMessage, sendZernioTextMessage } from "@/lib/zernio/send-message";
import { WhatsAppApiError } from "./errors";

/**
 * Por dónde sale cada respuesta: por el mismo camino por el que llegó la conversación.
 * - Si la conversación entró por Zernio (tiene zernioConversationId) → Zernio
 * - Si no → Kapso, como funcionaba antes
 * WHATSAPP_PROVIDER=zernio fuerza Zernio para todo (cuando Kapso ya esté desconectado).
 * Así se puede probar Zernio con un número de prueba sin tocar lo que hoy anda con Kapso.
 */
function viaZernio(target: SendTarget): boolean {
  if (target.zernioConversationId) return true;
  return process.env.WHATSAPP_PROVIDER?.trim().toLowerCase() === "zernio";
}

export interface SendTarget {
  /** Kapso: phone number id · Zernio: id de la cuenta de WhatsApp en Zernio */
  channelExternalId: string;
  to: string;
  zernioConversationId: string | null;
}

function requireZernioConversation(target: SendTarget): string {
  if (!target.zernioConversationId) {
    throw new WhatsAppApiError(
      "Esta conversación todavía no tiene id de Zernio: el contacto tiene que escribir primero.",
      409,
      true
    );
  }
  return target.zernioConversationId;
}

export async function sendWhatsAppText(target: SendTarget, text: string): Promise<{ wamid: string | null }> {
  if (viaZernio(target)) {
    return sendZernioTextMessage({
      accountId: target.channelExternalId,
      conversationId: requireZernioConversation(target),
      text,
    });
  }
  return sendKapsoTextMessage({ phoneNumberId: target.channelExternalId, to: target.to, text });
}

export async function sendWhatsAppImage(
  target: SendTarget,
  imageUrl: string,
  caption?: string
): Promise<{ wamid: string | null }> {
  if (viaZernio(target)) {
    return sendZernioImageMessage({
      accountId: target.channelExternalId,
      conversationId: requireZernioConversation(target),
      imageUrl,
      caption,
    });
  }
  return sendKapsoImageMessage({ phoneNumberId: target.channelExternalId, to: target.to, imageUrl, caption });
}

/** Arma el destino a partir de una conversación de la base de datos. */
export function targetFromConversation(conv: {
  zernioConversationId: string | null;
  channel: { kapsoPhoneNumberId: string };
  persona: { telefono: string | null };
}): SendTarget {
  return {
    channelExternalId: conv.channel.kapsoPhoneNumberId,
    to: conv.persona.telefono ?? "",
    zernioConversationId: conv.zernioConversationId,
  };
}
