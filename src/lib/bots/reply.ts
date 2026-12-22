import OpenAI from "openai";
import { prisma } from "@/lib/prisma";
import { sendWhatsAppImage, sendWhatsAppText, targetFromConversation } from "@/lib/whatsapp/send";
import { buildTranscriptLines } from "@/lib/messages/build-transcript";
import { buildBotSystemPrompt } from "@/lib/bots/system-prompt";
import { extractBotImages } from "@/lib/bots/media";
import { extractHandoffs, notifyHandoff } from "@/lib/bots/handoff";

const BOT_MODEL = process.env.OPENAI_BOT_MODEL || "gpt-4.1-mini";
const IMAGE_REPEAT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Groq: 413 (pedido muy grande) o 429 por tokens (pedido más grande que el límite por minuto). */
function isTooLargeError(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const err = e as { status?: number; code?: string; type?: string; error?: { type?: string } };
  if (err.status === 413) return true;
  return err.status === 429 && (err.type === "tokens" || err.error?.type === "tokens" || err.code === "rate_limit_exceeded");
}

/** Lo que escribió el cliente en sus últimos 2 mensajes (para detectar el talle que pide). */
function recentLeadText(messages: Array<{ direction: string; body: string | null }>): string {
  return messages
    .filter((m) => m.direction === "inbound" && m.body)
    .slice(-2)
    .map((m) => m.body)
    .join("\n");
}

export async function tryBotReply(conversationId: number) {
  const apiKey = process.env.API_KEY_OPENAI;
  if (!apiKey) return;

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      bot: true,
      channel: true,
      persona: true,
    },
  });
  if (!conversation || conversation.agentStatus !== "ON") return;
  if (!conversation.bot.activo) return;
  if (!conversation.persona.telefono) return;

  // Últimos 10 mensajes (los más recientes), en orden cronológico: entra en el límite de tokens del modelo
  const messages = (
    await prisma.message.findMany({
      where: { conversationId },
      orderBy: { sentAt: "desc" },
      take: 10,
    })
  ).reverse();

  const client = new OpenAI({ apiKey });
  const leadText = recentLeadText(messages);

  const ask = (systemPrompt: string, msgs: typeof messages) => {
    const history = buildTranscriptLines(msgs);
    return client.chat.completions.create({
      model: conversation.bot.model || BOT_MODEL,
      temperature: 0.7,
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: history
            ? `Historial:\n${history}\n\nRespondé al último mensaje del lead.`
            : "El lead acaba de escribir. Respondé con un saludo breve.",
        },
      ],
    });
  };

  let completion;
  try {
    completion = await ask(buildBotSystemPrompt(conversation.bot, leadText), messages);
  } catch (e) {
    if (!isTooLargeError(e)) throw e;
    // El modelo gratuito (Groq) rechaza pedidos de más de 8.000 tokens por minuto.
    // En vez de no responder, reintentamos con catálogo resumido y menos historial.
    console.warn(`[bot-reply] conv=${conversationId} pedido muy largo, reintento con versión corta`);
    completion = await ask(buildBotSystemPrompt(conversation.bot, leadText, { compact: true }), messages.slice(-4));
  }

  const raw = completion.choices[0]?.message?.content?.trim();
  if (!raw) return;

  const withoutImages = extractBotImages(raw, conversation.bot.slug);
  const { text, reasons } = extractHandoffs(withoutImages.text);
  const images = withoutImages.images;
  console.log(
    `[bot-reply] conv=${conversationId} imagenes pedidas: ${images.map((i) => i.key).join(",") || "ninguna"} | derivaciones: ${reasons.join(",") || "ninguna"}`
  );
  const target = targetFromConversation(conversation);
  let lastSent: { body: string; at: Date } | null = null;

  if (text) {
    const { wamid } = await sendWhatsAppText(target, text);
    const now = new Date();
    await prisma.message.create({
      data: {
        conversationId,
        direction: "outbound",
        senderType: "bot",
        type: "text",
        body: text,
        kapsoWamid: wamid,
        sentAt: now,
      },
    });
    lastSent = { body: text, at: now };
  }

  for (const image of images) {
    // No repetir la misma imagen a la misma persona en menos de 24 h
    const recent = await prisma.message.findFirst({
      where: {
        conversationId,
        direction: "outbound",
        type: "image",
        mediaUrl: image.url,
        sentAt: { gte: new Date(Date.now() - IMAGE_REPEAT_WINDOW_MS) },
      },
    });
    if (recent) {
      console.log(`[bot-reply] conv=${conversationId} imagen ${image.key} ya enviada en las ultimas 24 h`);
      continue;
    }

    try {
      const { wamid } = await sendWhatsAppImage(target, image.url, image.caption);
      const now = new Date();
      await prisma.message.create({
        data: {
          conversationId,
          direction: "outbound",
          senderType: "bot",
          type: "image",
          body: image.caption,
          mediaUrl: image.url,
          kapsoWamid: wamid,
          sentAt: now,
          metadata: { botImage: image.key },
        },
      });
      lastSent = { body: image.caption, at: now };
      console.log(`[bot-reply] conv=${conversationId} imagen ${image.key} enviada`);
    } catch (e) {
      console.error(`[bot-reply] no se pudo enviar la imagen ${image.key}:`, e);
    }
  }

  if (reasons.length > 0) {
    await notifyHandoff(conversationId, reasons).catch((e) => {
      console.error(`[bot-reply] conv=${conversationId} no se pudo marcar la derivación:`, e);
    });
  }

  if (!lastSent) return;

  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      lastMessageText: lastSent.body.slice(0, 500),
      lastMessageAt: lastSent.at,
      lastOutboundAt: lastSent.at,
    },
  });

  const { syncConversationMessageTimes } = await import(
    "@/lib/auto-messages/sync-message-times"
  );
  await syncConversationMessageTimes(conversationId).catch(() => {});
}
