/**
 * Derivaciones al equipo humano.
 * El modelo escribe una marca en su respuesta, por ejemplo [[DERIVAR:envio]]; el sistema la saca del texto,
 * etiqueta la conversación como "Pendiente equipo" (se ve en el Inbox) y avisa por email.
 * El equipo resuelve el pendiente sacando la etiqueta desde "Editar etiquetas" en la conversación.
 */
import { prisma } from "@/lib/prisma";
import { applyTagKeys } from "@/lib/tags/apply-tag-keys";
import { sendNotificationEmail } from "@/lib/notify/email";

export const HANDOFF_CATEGORY_KEY = "pendiente_equipo";

export const HANDOFF_REASONS: Record<string, string> = {
  envio: "Consulta de envío o pedido",
  reclamo: "Reclamo o producto con falla",
  pago: "Pago o transferencia",
  cita: "Cita en el showroom o entrega",
  cambio: "Cambio de producto",
  otro: "Otra consulta",
};

const MARKER = /\[\[\s*DERIVAR\s*:\s*([a-z_]+)\s*\]\]/gi;

/** Saca las marcas de derivación del texto y devuelve los motivos conocidos. */
export function extractHandoffs(text: string): { text: string; reasons: string[] } {
  const reasons = new Set<string>();
  for (const m of text.matchAll(MARKER)) {
    const key = m[1].toLowerCase();
    reasons.add(HANDOFF_REASONS[key] ? key : "otro");
  }

  const cleaned = text
    .replace(MARKER, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { text: cleaned, reasons: [...reasons] };
}

/** Crea (si no existen) la categoría y las etiquetas de pendientes. */
async function ensureHandoffTags(): Promise<void> {
  const category = await prisma.tagCategory.upsert({
    where: { key: HANDOFF_CATEGORY_KEY },
    create: {
      key: HANDOFF_CATEGORY_KEY,
      nombre: "Pendiente equipo",
      descripcion: "El bot derivó la consulta a una persona. Sacá la etiqueta cuando esté resuelta.",
      scope: "conversation",
      cardinality: "multiple",
    },
    update: {},
  });

  for (const [key, nombre] of Object.entries(HANDOFF_REASONS)) {
    await prisma.tag.upsert({
      where: { key: `${HANDOFF_CATEGORY_KEY}:${key}` },
      create: { categoryId: category.id, key: `${HANDOFF_CATEGORY_KEY}:${key}`, nombre },
      update: {},
    });
  }
}

function panelBaseUrl(): string | null {
  const explicit = process.env.APP_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const railway = process.env.RAILWAY_PUBLIC_DOMAIN?.trim();
  return railway ? `https://${railway}` : null;
}

/**
 * Marca la conversación como pendiente para el equipo y avisa por email.
 * Si ya estaba pendiente por el mismo motivo, no vuelve a avisar.
 */
export async function notifyHandoff(conversationId: number, reasons: string[]): Promise<void> {
  if (reasons.length === 0) return;
  await ensureHandoffTags();

  const tagKeys = reasons.map((r) => `${HANDOFF_CATEGORY_KEY}:${r}`);
  const alreadyPending = await prisma.tagAssignment.findMany({
    where: { entityType: "conversation", entityId: conversationId, tag: { key: { in: tagKeys } } },
    include: { tag: true },
  });
  const pendingKeys = new Set(alreadyPending.map((a) => a.tag.key));
  const newReasons = reasons.filter((r) => !pendingKeys.has(`${HANDOFF_CATEGORY_KEY}:${r}`));
  if (newReasons.length === 0) return;

  await applyTagKeys({
    entityType: "conversation",
    entityId: conversationId,
    tagKeys: newReasons.map((r) => `${HANDOFF_CATEGORY_KEY}:${r}`),
    source: "auto",
  });

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { persona: true, bot: { select: { nombre: true } } },
  });
  if (!conversation) return;

  const lastInbound = await prisma.message.findFirst({
    where: { conversationId, direction: "inbound" },
    orderBy: { sentAt: "desc" },
  });

  const cliente = conversation.persona.nombre || conversation.persona.telefono || "Cliente";
  const motivos = newReasons.map((r) => HANDOFF_REASONS[r]).join(", ");
  const base = panelBaseUrl();
  const link = base ? `${base}/admin/conversations/${conversationId}` : null;

  await sendNotificationEmail({
    subject: `Pendiente: ${motivos} — ${cliente}`,
    text: [
      `El asistente (${conversation.bot.nombre}) derivó una consulta al equipo.`,
      "",
      `Cliente: ${cliente}`,
      conversation.persona.telefono ? `Teléfono: +${conversation.persona.telefono}` : null,
      `Motivo: ${motivos}`,
      lastInbound?.body ? `Último mensaje del cliente: "${lastInbound.body.slice(0, 500)}"` : null,
      "",
      link ? `Ver la conversación: ${link}` : "Ver la conversación en el Inbox del panel.",
      "",
      "Cuando esté resuelto, sacá la etiqueta \"Pendiente equipo\" desde Editar etiquetas.",
    ]
      .filter((line) => line !== null)
      .join("\n"),
  });
}
