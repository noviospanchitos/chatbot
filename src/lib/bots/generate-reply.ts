import OpenAI from "openai";
import { buildTranscriptLines } from "@/lib/messages/build-transcript";

const BOT_MODEL = process.env.OPENAI_BOT_MODEL || "gpt-4.1-mini";

type Msg = {
  direction: string;
  senderType: string;
  body: string | null;
  transcript?: string | null;
};

export async function generateBotReplyText(params: {
  promptText: string;
  model?: string;
  messages: Msg[];
}): Promise<string> {
  const apiKey = process.env.API_KEY_OPENAI;
  if (!apiKey) {
    throw new Error("API_KEY_OPENAI no configurada");
  }

  const history = buildTranscriptLines(params.messages);
  const client = new OpenAI({ apiKey });

  const completion = await client.chat.completions.create({
    model: params.model || BOT_MODEL,
    temperature: 0.7,
    messages: [
      { role: "system", content: params.promptText },
      {
        role: "user",
        content: history
          ? `Historial:\n${history}\n\nRespondé al último mensaje del lead.`
          : "El lead acaba de escribir. Respondé con un saludo breve.",
      },
    ],
  });

  const text = completion.choices[0]?.message?.content?.trim();
  if (!text) throw new Error("El modelo no devolvió texto");
  return text;
}
