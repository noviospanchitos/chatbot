import { NextResponse } from "next/server";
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

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const url = new URL(req.url);
  const all = url.searchParams.get("all") === "1";
  const full = url.searchParams.get("full") === "1";

  const bots = await prisma.bot.findMany({
    where: all ? {} : { activo: true },
    orderBy: { nombre: "asc" },
    select: full
      ? undefined
      : {
          id: true,
          slug: true,
          nombre: true,
          model: true,
          version: true,
          activo: true,
          catalogUrl: true,
          catalogSyncedAt: true,
        },
  });

  return NextResponse.json({ data: bots });
}

const createSchema = z.object({
  slug: z.string().min(1).max(80),
  nombre: z.string().min(1).max(160),
  promptText: z.string().min(1),
  taggingPromptText: z.string().optional().nullable(),
  model: z.string().max(80).optional(),
  version: z.string().max(40).optional().nullable(),
  activo: z.boolean().optional(),
  catalogUrl: z.string().url().max(500).optional().nullable().or(z.literal("")),
});

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!canWrite(auth.session)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  try {
    const body = createSchema.parse(await req.json());
    const taggingPromptText =
      body.taggingPromptText?.trim() ||
      defaultTaggingPromptFromBotPrompt(body.promptText);

    const bot = await prisma.bot.create({
      data: {
        slug: body.slug,
        nombre: body.nombre,
        promptText: body.promptText,
        taggingPromptText,
        model: body.model || "gpt-4.1-mini",
        version: body.version ?? null,
        activo: body.activo ?? true,
        catalogUrl: body.catalogUrl || null,
      },
    });
    return NextResponse.json({ data: bot }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
