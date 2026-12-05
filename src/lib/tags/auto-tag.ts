import OpenAI from "openai";
import { prisma } from "@/lib/prisma";
import { buildTranscriptLines } from "@/lib/messages/build-transcript";
import { defaultTaggingPromptFromBotPrompt } from "@/lib/tags/default-tagging-prompt";
import { applyTagKeys } from "./apply-tag-keys";

const TAGGING_MODEL = process.env.OPENAI_TAGGING_MODEL || "gpt-4.1-mini";

export async function loadValidTagKeySet(scope: "conversation" | "persona" | "both") {
  const categories = await prisma.tagCategory.findMany({
    where: {
      activo: true,
      OR: [{ scope }, { scope: "both" }],
    },
    include: { tags: { where: { activo: true } } },
  });
  const keys = new Set<string>();
  for (const c of categories) {
    for (const t of c.tags) keys.add(t.key);
  }
  return keys;
}

function buildSystemPrompt(validKeysList: string[], taggingInstructions: string) {
  return `${taggingInstructions.trim()}

---

Sos un clasificador CRM. Solo respondés JSON válido.

Incluí en conversation_tag_keys y persona_tag_keys solo keys del catálogo con evidencia clara.
Máximo una key por categoría (prefijo antes de ":").

Catálogo:
${validKeysList.join("\n")}

Salida exacta:
{"conversation_tag_keys":[],"persona_tag_keys":[]}`;
}

function parseJson(content: string) {
  const trimmed = content.trim();
  try {
    return JSON.parse(trimmed) as {
      conversation_tag_keys?: string[];
      persona_tag_keys?: string[];
    };
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as {
        conversation_tag_keys?: string[];
        persona_tag_keys?: string[];
      };
    }
    throw new Error("JSON inválido del modelo");
  }
}

export async function autoTagFromTranscript(
  transcript: string,
  options?: { taggingPromptText?: string | null; botPromptText?: string }
) {
  const apiKey = process.env.API_KEY_OPENAI;
  if (!apiKey) throw new Error("API_KEY_OPENAI no configurada");
  if (!transcript.trim()) throw new Error("Sin mensajes para analizar");

  const convKeys = await loadValidTagKeySet("conversation");
  const personaKeys = await loadValidTagKeySet("persona");
  const allKeys = new Set([...convKeys, ...personaKeys]);

  const taggingInstructions =
    options?.taggingPromptText?.trim() ||
    (options?.botPromptText
      ? defaultTaggingPromptFromBotPrompt(options.botPromptText)
      : defaultTaggingPromptFromBotPrompt(
          "Asistente de ventas por WhatsApp. Clasificá fase, perfil, temperatura y segmento según el diálogo."
        ));

  const client = new OpenAI({ apiKey });
  const completion = await client.chat.completions.create({
    model: TAGGING_MODEL,
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: buildSystemPrompt([...allKeys].sort(), taggingInstructions),
      },
      { role: "user", content: `Transcript:\n${transcript}` },
    ],
  });

  const raw = completion.choices[0]?.message?.content || "{}";
  const parsed = parseJson(raw);

  const conversationTagKeys = (parsed.conversation_tag_keys || []).filter((k) =>
    convKeys.has(k)
  );
  const personaTagKeys = (parsed.persona_tag_keys || []).filter((k) => personaKeys.has(k));

  return {
    conversation_tag_keys: conversationTagKeys,
    persona_tag_keys: personaTagKeys,
    model: TAGGING_MODEL,
    raw: parsed,
  };
}

export async function autoTagConversation(params: {
  conversationId: number;
  triggeredByUserId?: number;
}) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: params.conversationId },
    include: { persona: true, bot: true },
  });
  if (!conversation) throw new Error("Conversación no encontrada");

  const messages = await prisma.message.findMany({
    where: { conversationId: params.conversationId },
    orderBy: { sentAt: "asc" },
    take: 120,
  });

  const transcript = buildTranscriptLines(messages);
  const result = await autoTagFromTranscript(transcript, {
    taggingPromptText: conversation.bot.taggingPromptText,
    botPromptText: conversation.bot.promptText,
  });

  const conversationTagKeys = result.conversation_tag_keys;
  const personaTagKeys = result.persona_tag_keys;

  await applyTagKeys({
    entityType: "conversation",
    entityId: conversation.id,
    tagKeys: conversationTagKeys,
    source: "auto",
    assignedByUserId: params.triggeredByUserId,
  });

  await applyTagKeys({
    entityType: "persona",
    entityId: conversation.personaId,
    tagKeys: personaTagKeys,
    source: "auto",
    assignedByUserId: params.triggeredByUserId,
  });

  await prisma.taggingRun.create({
    data: {
      entityType: "conversation",
      entityId: conversation.id,
      triggeredByUserId: params.triggeredByUserId ?? null,
      model: TAGGING_MODEL,
      rawJson: result.raw as object,
      appliedKeys: {
        conversation_tag_keys: conversationTagKeys,
        persona_tag_keys: personaTagKeys,
      },
    },
  });

  return {
    conversation_tag_keys: conversationTagKeys,
    persona_tag_keys: personaTagKeys,
    model: result.model,
  };
}
