import { sendKapsoImageMessage, sendKapsoTextMessage } from "@/lib/kapso/send-message";
import { sendZernioImageMessage, sendZernioTextMessage } from "@/lib/zernio/send-message";
import { WhatsAppApiError } from "./errors";

/**
 * Por dónde salen los mensajes de WhatsApp.
 * WHATSAPP_PROVIDER=zernio  → Zernio
 * cualquier otro valor o vacío → Kapso (como funcionaba antes)
 * Cambiar esta variable en Railway es la forma de pasar de uno a otro (y de volver atrás).
 */
export function whatsappProvider(): "zernio" | "kapso" {
  return process.env.WHATSAPP_PROVIDER?.trim().toLowerCase() === "zernio" ? "zernio" : "kapso";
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
  if (whatsappProvider() === "zernio") {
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
  if (whatsappProvider() === "zernio") {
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
