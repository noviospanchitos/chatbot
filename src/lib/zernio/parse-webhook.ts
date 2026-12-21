import { normalizePhone } from "@/lib/phone";
import type { ParsedKapsoMessage } from "@/lib/kapso/parse-webhook";

export type ParsedInboundMessage = ParsedKapsoMessage & { zernioConversationId: string | null };

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

function parseDate(value: unknown): Date {
  if (typeof value === "number") {
    const d = new Date(value > 9999999999 ? value : value * 1000);
    if (!isNaN(d.getTime())) return d;
  }
  if (typeof value === "string" && value.trim()) {
    const d = new Date(value);
    if (!isNaN(d.getTime())) return d;
  }
  return new Date();
}

/**
 * Decide si un evento de Zernio es un mensaje NUEVO de un cliente por WhatsApp
 * que este panel tiene que procesar. Todo lo demás se ignora.
 */
export function isZernioWhatsAppInbound(body: Obj): boolean {
  if (body.event !== "message.received") return false;
  if (body.test === true) return false;
  const message = obj(body.message);
  if (!message) return false;
  if (String(message.platform || "").toLowerCase() !== "whatsapp") return false;
  if (message.direction && message.direction !== "incoming") return false;
  // Otra app es dueña de la conversación: no responder
  if (obj(body.metadata)?.standby === true || obj(message.metadata)?.standby === true) return false;
  return true;
}

export function extractZernioMessageInfo(body: Obj): ParsedInboundMessage {
  const message = obj(body.message) ?? {};
  const account = obj(body.account) ?? {};
  const conversation = obj(body.conversation) ?? {};
  const sender = obj(message.sender) ?? {};
  const attachments = Array.isArray(message.attachments) ? (message.attachments as unknown[]).map(obj).filter(Boolean) as Obj[] : [];
  const first = attachments[0];

  const phone =
    normalizePhone(str(sender.phoneNumber) ?? "") ||
    normalizePhone(str(sender.id) ?? "") ||
    null;

  const attType = first ? String(first.type || "file").toLowerCase() : null;
  const type = attType ? (attType === "file" ? "document" : attType) : "text";

  return {
    // En este panel, el "id del canal" de Zernio es el id de la cuenta de WhatsApp en Zernio
    phoneNumberId: str(account.id) || str(account.accountId) || str(message.accountId),
    pacientePhone: phone,
    text: str(message.text),
    timestamp: parseDate(message.sentAt ?? body.timestamp),
    wamid: str(message.platformMessageId) || str(message.id),
    type,
    mediaUrl: first ? str(first.url) : null,
    transcript: null,
    raw: body,
    zernioConversationId: str(message.conversationId) || str(conversation.id),
  };
}
