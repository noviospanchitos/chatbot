import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import { generateBotReplyText } from "@/lib/bots/generate-reply";
import { buildBotSystemPrompt } from "@/lib/bots/system-prompt";
import { extractBotImages } from "@/lib/bots/media";
import { extractHandoffs, HANDOFF_REASONS } from "@/lib/bots/handoff";
import { apiError } from "@/lib/api-errors";

export const dynamic = "force-dynamic";

const schema = z.object({
  botId: z.number().int(),
  messages: z.array(
    z.object({
      direction: z.string(),
      senderType: z.string(),
      body: z.string().nullable(),
    })
  ),
});

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  if (
    !hasPermission(auth.session, "bots:read") &&
    !hasPermission(auth.session, "*")
  ) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  try {
    const body = schema.parse(await req.json());
    const bot = await prisma.bot.findUnique({ where: { id: body.botId } });
    if (!bot || !bot.activo) {
      return NextResponse.json({ error: "Bot no encontrado" }, { status: 404 });
    }

    const raw = await generateBotReplyText({
      promptText: buildBotSystemPrompt(
        bot,
        body.messages
          .filter((m) => m.direction === "inbound" && m.body)
          .slice(-2)
          .map((m) => m.body)
          .join("\n")
      ),
      model: bot.model,
      messages: body.messages,
    });

    // En WhatsApp la imagen va en un mensaje aparte; en la simulación se avisa con una línea
    const withoutImages = extractBotImages(raw, bot.slug);
    const { text, reasons } = extractHandoffs(withoutImages.text);
    const images = withoutImages.images;
    const imageNotes = images.map((img) => `📎 [Imagen: ${img.key}] ${img.caption}\n${img.url}`);
    // En la simulación no se marca la conversación ni se manda email: solo se avisa
    const handoffNotes = reasons.map((r) => `🙋 [Se derivaría al equipo: ${HANDOFF_REASONS[r]}]`);
    const previewText = [text, ...imageNotes, ...handoffNotes].filter(Boolean).join("\n\n");

    return NextResponse.json({ text: previewText, images, preview: true });
  } catch (e) {
    return apiError(e);
  }
}
