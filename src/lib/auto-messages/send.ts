import type { AutoMessageRule, Bot, Channel, Conversation, Persona } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendKapsoTextMessage } from "@/lib/kapso/send-message";
import { KapsoApiError } from "@/lib/kapso/errors";
import { renderAutoMessageTemplate } from "./render-template";
import { generateAutoMessageAiText } from "./generate-ai";
import { buildBotSystemPrompt } from "@/lib/bots/system-prompt";
import { extractBotImages } from "@/lib/bots/media";
import { extractHandoffs } from "@/lib/bots/handoff";

type RuleWithBot = AutoMessageRule & { bot: Bot | null };

export async function sendAutoMessageForRule(params: {
  conversation: Conversation & {
    persona: Persona;
    channel: Channel;
    bot: Bot;
  };
  rule: RuleWithBot;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { conversation, rule } = params;

  if (!conversation.persona.telefono) {
    return { ok: false, reason: "no_phone" };
  }

  let text: string;
  let senderType: "bot" | "system";

  if (rule.contentMode === "template") {
    if (!rule.messageTemplate?.trim()) {
      return { ok: false, reason: "empty_template" };
    }
    text = renderAutoMessageTemplate(rule.messageTemplate, conversation.persona);
    senderType = "system";
  } else {
    const bot = rule.bot ?? conversation.bot;
    if (!bot.activo) {
      return { ok: false, reason: "bot_inactive" };
    }
    // Últimos 10 mensajes (los más recientes), en orden cronológico: entra en el límite de tokens del modelo
    const messages = (
      await prisma.message.findMany({
        where: { conversationId: conversation.id },
        orderBy: { sentAt: "desc" },
        take: 10,
      })
    ).reverse();
    try {
      const raw = await generateAutoMessageAiText({
        promptText: buildBotSystemPrompt(bot),
        model: bot.model,
        aiPromptAddon: rule.aiPromptAddon,
        messages,
      });
      // Los seguimientos van solo como texto: se descartan las marcas de imagen
      text = extractHandoffs(extractBotImages(raw, bot.slug).text).text;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "ai_error";
      return { ok: false, reason: msg };
    }
    if (!text) {
      return { ok: false, reason: "empty_ai_text" };
    }
    senderType = "bot";
  }

  try {
    const { wamid } = await sendKapsoTextMessage({
      phoneNumberId: conversation.channel.kapsoPhoneNumberId,
      to: conversation.persona.telefono,
      text,
    });

    const now = new Date();
    await prisma.$transaction([
      prisma.message.create({
        data: {
          conversationId: conversation.id,
          direction: "outbound",
          senderType,
          type: "text",
          body: text,
          kapsoWamid: wamid,
          sentAt: now,
          metadata: { autoMessageRuleId: rule.id },
        },
      }),
      prisma.conversation.update({
        where: { id: conversation.id },
        data: {
          lastMessageText: text.slice(0, 500),
          lastMessageAt: now,
          lastOutboundAt: now,
        },
      }),
      prisma.autoMessageDelivery.create({
        data: {
          conversationId: conversation.id,
          ruleId: rule.id,
          sentAt: now,
        },
      }),
    ]);

    return { ok: true };
  } catch (e) {
    if (e instanceof KapsoApiError && e.message.includes("24-hour")) {
      return { ok: false, reason: "outside_24h_window" };
    }
    throw e;
  }
}
