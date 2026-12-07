import OpenAI from "openai";
import { prisma } from "@/lib/prisma";
import { sendKapsoTextMessage } from "@/lib/kapso/send-message";
import { buildTranscriptLines } from "@/lib/messages/build-transcript";
import { buildBotSystemPrompt } from "@/lib/bots/system-prompt";

const BOT_MODEL = process.env.OPENAI_BOT_MODEL || "gpt-4.1-mini";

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

  // Últimos 20 mensajes (los más recientes), en orden cronológico
  const messages = (
    await prisma.message.findMany({
      where: { conversationId },
      orderBy: { sentAt: "desc" },
      take: 20,
    })
  ).reverse();

  const history = buildTranscriptLines(messages);
  const client = new OpenAI({ apiKey });

  const completion = await client.chat.completions.create({
    model: conversation.bot.model || BOT_MODEL,
    temperature: 0.7,
    messages: [
      { role: "system", content: buildBotSystemPrompt(conversation.bot) },
      {
        role: "user",
        content: history
          ? `Historial:\n${history}\n\nRespondé al último mensaje del lead.`
          : "El lead acaba de escribir. Respondé con un saludo breve.",
      },
    ],
  });

  const text = completion.choices[0]?.message?.content?.trim();
  if (!text) return;

  const { wamid } = await sendKapsoTextMessage({
    phoneNumberId: conversation.channel.kapsoPhoneNumberId,
    to: conversation.persona.telefono,
    text,
  });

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

  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      lastMessageText: text.slice(0, 500),
      lastMessageAt: now,
      lastOutboundAt: now,
    },
  });

  const { syncConversationMessageTimes } = await import(
    "@/lib/auto-messages/sync-message-times"
  );
  await syncConversationMessageTimes(conversationId).catch(() => {});
}
