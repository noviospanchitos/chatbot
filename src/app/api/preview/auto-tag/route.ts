import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import { prisma } from "@/lib/prisma";
import { autoTagFromTranscript } from "@/lib/tags/auto-tag";
import { buildTranscriptLines } from "@/lib/messages/build-transcript";
import { apiError } from "@/lib/api-errors";

export const dynamic = "force-dynamic";

const schema = z.object({
  botId: z.number().int().positive().optional(),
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
    !hasPermission(auth.session, "tags:auto") &&
    !hasPermission(auth.session, "*")
  ) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  try {
    const body = schema.parse(await req.json());
    const transcript = buildTranscriptLines(body.messages);

    let taggingOpts: { taggingPromptText?: string | null; botPromptText?: string } | undefined;
    if (body.botId) {
      const bot = await prisma.bot.findUnique({ where: { id: body.botId } });
      if (bot) {
        taggingOpts = {
          taggingPromptText: bot.taggingPromptText,
          botPromptText: bot.promptText,
        };
      }
    }

    const result = await autoTagFromTranscript(transcript, taggingOpts);
    return NextResponse.json({ ...result, preview: true });
  } catch (e) {
    return apiError(e);
  }
}
