import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import type { SessionPayload } from "@/lib/auth/session";
import { apiError } from "@/lib/api-errors";
import { defaultTaggingPromptFromBotPrompt } from "@/lib/tags/default-tagging-prompt";

export const dynamic = "force-dynamic";

function canWrite(session: SessionPayload) {
  return hasPermission(session, "bots:write") || hasPermission(session, "*");
}

const patchSchema = z.object({
  slug: z.string().min(1).max(80).optional(),
  nombre: z.string().min(1).max(160).optional(),
  promptText: z.string().min(1).optional(),
  taggingPromptText: z.string().optional().nullable(),
  model: z.string().max(80).optional(),
  version: z.string().max(40).optional().nullable(),
  activo: z.boolean().optional(),
  catalogUrl: z.string().url().max(500).optional().nullable().or(z.literal("")),
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const id = parseInt((await params).id, 10);
  const bot = await prisma.bot.findUnique({ where: { id } });
  if (!bot) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  return NextResponse.json({ data: bot });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!canWrite(auth.session)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  try {
    const id = parseInt((await params).id, 10);
    const body = patchSchema.parse(await req.json());

    const data: Prisma.BotUpdateInput = { ...body };
    if (body.catalogUrl !== undefined) {
      const current = await prisma.bot.findUnique({ where: { id } });
      data.catalogUrl = body.catalogUrl || null;
      if ((current?.catalogUrl ?? null) !== data.catalogUrl) {
        data.catalogText = null;
        data.catalogSyncedAt = null;
      }
    }
    if (body.taggingPromptText === "") {
      const current = await prisma.bot.findUnique({ where: { id } });
      const promptText = body.promptText ?? current?.promptText ?? "";
      data.taggingPromptText = defaultTaggingPromptFromBotPrompt(promptText);
    } else if (body.taggingPromptText !== undefined) {
      data.taggingPromptText = body.taggingPromptText;
    }

    const bot = await prisma.bot.update({ where: { id }, data });
    return NextResponse.json({ data: bot });
  } catch (e) {
    return apiError(e);
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!canWrite(auth.session)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  const id = parseInt((await params).id, 10);
  await prisma.bot.update({ where: { id }, data: { activo: false } });
  return NextResponse.json({ ok: true });
}
