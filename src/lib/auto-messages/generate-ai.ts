import OpenAI from "openai";
import { buildTranscriptLines } from "@/lib/messages/build-transcript";

const BOT_MODEL = process.env.OPENAI_BOT_MODEL || "gpt-4.1-mini";

type Msg = {
  direction: string;
  senderType: string;
  body: string | null;
  transcript?: string | null;
};

export async function generateAutoMessageAiText(params: {
  promptText: string;
  model?: string;
  aiPromptAddon?: string | null;
  messages: Msg[];
}): Promise<string> {
  const apiKey = process.env.API_KEY_OPENAI;
  if (!apiKey) {
    throw new Error("API_KEY_OPENAI no configurada");
  }

  const history = buildTranscriptLines(params.messages);
  const systemParts = [params.promptText];
  if (params.aiPromptAddon?.trim()) {
    systemParts.push(params.aiPromptAddon.trim());
  }

  const client = new OpenAI({ apiKey });
  const completion = await client.chat.completions.create({
    model: params.model || BOT_MODEL,
    temperature: 0.7,
    messages: [
      { role: "system", content: systemParts.join("\n\n") },
      {
        role: "user",
        content: history
          ? `Historial:\n${history}\n\nEl lead no respondió después de nuestro último mensaje. Enviá un mensaje breve de seguimiento sin repetir lo ya dicho.`
          : "El lead no respondió. Enviá un mensaje breve de seguimiento.",
      },
    ],
  });

  const text = completion.choices[0]?.message?.content?.trim();
  if (!text) throw new Error("El modelo no devolvió texto");
  return text;
}
