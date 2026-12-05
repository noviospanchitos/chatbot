import { normalizePhone, onlyDigits } from "@/lib/phone";

export interface ParsedKapsoMessage {
  phoneNumberId: string | null;
  pacientePhone: string | null;
  text: string | null;
  timestamp: Date;
  wamid: string | null;
  type: string;
  mediaUrl: string | null;
  transcript: string | null;
  raw: Record<string, unknown>;
}

function parseTimestamp(value: unknown): Date {
  if (value instanceof Date && !isNaN(value.getTime())) return value;
  const raw = String(value ?? "").trim();
  if (!raw) return new Date();
  const numeric = Number(raw);
  if (!Number.isNaN(numeric)) {
    const millis = numeric > 9999999999 ? numeric : numeric * 1000;
    const d = new Date(millis);
    if (!isNaN(d.getTime())) return d;
  }
  const parsed = new Date(raw);
  return isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function extractKapsoMessageInfo(body: Record<string, unknown> = {}): ParsedKapsoMessage {
  const result: ParsedKapsoMessage = {
    phoneNumberId: null,
    pacientePhone: null,
    text: null,
    timestamp: new Date(),
    wamid: null,
    type: "text",
    mediaUrl: null,
    transcript: null,
    raw: body,
  };

  let phoneNumberId: string | null = null;
  const entry = Array.isArray(body.entry) ? (body.entry[0] as Record<string, unknown>) : null;
  if (entry) {
    phoneNumberId = String(entry.id || entry.phone_number_id || "");
    const changes = entry.changes as Array<{ value?: { metadata?: { phone_number_id?: string } } }> | undefined;
    if (!phoneNumberId && changes?.[0]?.value?.metadata?.phone_number_id) {
      phoneNumberId = changes[0].value.metadata.phone_number_id;
    }
  }
  if (!phoneNumberId && body.metadata && typeof body.metadata === "object") {
    const m = body.metadata as { phone_number_id?: string };
    phoneNumberId = m.phone_number_id || null;
  }
  if (!phoneNumberId && body.phone_number_id) {
    phoneNumberId = String(body.phone_number_id);
  }
  result.phoneNumberId = phoneNumberId?.trim() || null;

  const message =
    (body.message as Record<string, unknown>) ||
    (Array.isArray(body.messages) ? (body.messages[0] as Record<string, unknown>) : null) ||
    null;

  if (!message) return result;

  const kapso = message.kapso as Record<string, unknown> | undefined;
  const direction = kapso?.direction as string | undefined;

  const textFromFields =
    (message.text as { body?: string })?.body ||
    (kapso?.content as string) ||
    (message.caption as string) ||
    null;

  result.text = typeof textFromFields === "string" ? textFromFields.trim() : null;
  result.timestamp = parseTimestamp(message.timestamp || kapso?.timestamp);
  result.wamid = message.id ? String(message.id) : null;
  result.type = String(message.type || "text").toLowerCase();

  const candidates: string[] = [];
  if (direction === "inbound") {
    if (message.from) candidates.push(String(message.from));
    if (kapso?.from) candidates.push(String(kapso.from));
  } else if (direction === "outbound") {
    if (message.to) candidates.push(String(message.to));
    if (kapso?.to) candidates.push(String(kapso.to));
  } else {
    if (message.from) candidates.push(String(message.from));
    if (message.to) candidates.push(String(message.to));
  }
  for (const c of candidates) {
    const n = normalizePhone(c);
    if (n) {
      result.pacientePhone = n;
      break;
    }
  }

  if (result.type === "audio") {
    const tr = (kapso?.transcript as { text?: string })?.text;
    result.transcript = tr || null;
    result.mediaUrl = (kapso?.media_url as string) || null;
  } else if (["image", "video", "document"].includes(result.type)) {
    result.mediaUrl = (kapso?.media_url as string) || null;
  }

  return result;
}

export function isInbound(body: Record<string, unknown>): boolean {
  const message = body.message as Record<string, unknown> | undefined;
  const kapso = message?.kapso as { direction?: string } | undefined;
  return kapso?.direction === "inbound";
}
