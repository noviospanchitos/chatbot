export type ExportMessage = {
  sentAt: string;
  direction: string;
  senderType: string;
  body: string | null;
  senderLabel?: string;
  senderUser?: { nombre: string } | null;
};

export type ExportConversationMeta = {
  contactName: string;
  phone?: string | null;
  channel?: string | null;
  bot?: string | null;
  conversationId?: string | number;
  tags?: string[];
  preview?: boolean;
};

function formatSentAt(iso: string): string {
  try {
    return new Date(iso).toLocaleString("es-AR", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

function senderName(m: ExportMessage): string {
  if (m.senderLabel) return m.senderLabel;
  if (m.direction === "inbound" || m.senderType === "persona") return "Cliente";
  if (m.senderType === "bot") return "Bot";
  if (m.senderUser?.nombre) return m.senderUser.nombre;
  return "Agente";
}

export function formatConversationTxt(
  meta: ExportConversationMeta,
  messages: ExportMessage[]
): string {
  const lines: string[] = [];
  const exportedAt = new Date().toLocaleString("es-AR");

  lines.push(meta.preview ? "=== CONVERSACIÓN (MODO PREVIEW) ===" : "=== CONVERSACIÓN ===");
  lines.push(`Contacto: ${meta.contactName}`);
  if (meta.phone) lines.push(`Teléfono: ${meta.phone}`);
  if (meta.channel) lines.push(`Canal: ${meta.channel}`);
  if (meta.bot) lines.push(`Bot: ${meta.bot}`);
  if (meta.conversationId != null) lines.push(`ID conversación: ${meta.conversationId}`);
  lines.push(`Exportado: ${exportedAt}`);
  if (meta.preview) {
    lines.push("");
    lines.push("(Simulación local — no incluye mensajes reales de WhatsApp/Kapso)");
  }

  if (meta.tags && meta.tags.length > 0) {
    lines.push("");
    lines.push("--- Etiquetas ---");
    for (const t of meta.tags) lines.push(`• ${t}`);
  }

  lines.push("");
  lines.push("--- Mensajes ---");
  lines.push("");

  if (messages.length === 0) {
    lines.push("(sin mensajes)");
  } else {
    for (const m of messages) {
      const text = (m.body || "").trim();
      if (!text) continue;
      lines.push(`[${formatSentAt(m.sentAt)}] ${senderName(m)}:`);
      lines.push(text);
      lines.push("");
    }
  }

  return lines.join("\n").trimEnd() + "\n";
}

export function sanitizeFilenamePart(value: string): string {
  return value
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 60) || "conversacion";
}

export function downloadTxtFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".txt") ? filename : `${filename}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportConversationTxt(
  meta: ExportConversationMeta,
  messages: ExportMessage[]
) {
  const content = formatConversationTxt(meta, messages);
  const base = sanitizeFilenamePart(meta.phone || meta.contactName);
  const suffix = meta.preview ? "_preview" : meta.conversationId ? `_${meta.conversationId}` : "";
  const date = new Date().toISOString().slice(0, 10);
  downloadTxtFile(`chat_${base}${suffix}_${date}.txt`, content);
}
