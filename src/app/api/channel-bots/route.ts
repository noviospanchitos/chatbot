import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import type { SessionPayload } from "@/lib/auth/session";
import { apiError } from "@/lib/api-errors";

export const dynamic = "force-dynamic";

function canWrite(session: SessionPayload) {
  return hasPermission(session, "bots:write") || hasPermission(session, "*");
}

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const url = new URL(req.url);
  const channelId = url.searchParams.get("channelId");

  const rows = await prisma.channelBot.findMany({
    where: channelId ? { channelId: parseInt(channelId, 10) } : {},
    include: {
      channel: { select: { id: true, nombre: true } },
      bot: { select: { id: true, nombre: true, slug: true } },
    },
    orderBy: [{ channelId: "asc" }, { botId: "asc" }],
  });

  return NextResponse.json({ data: rows });
}

const createSchema = z.object({
  channelId: z.number().int(),
  botId: z.number().int(),
  weight: z.number().int().min(1).default(100),
  experimentSlug: z.string().max(80).optional().nullable(),
  activo: z.boolean().optional(),
});

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!canWrite(auth.session)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  try {
    const body = createSchema.parse(await req.json());
    const row = await prisma.channelBot.create({
      data: {
        channelId: body.channelId,
        botId: body.botId,
        weight: body.weight,
        experimentSlug: body.experimentSlug ?? null,
        activo: body.activo ?? true,
      },
      include: { channel: true, bot: true },
    });
    return NextResponse.json({ data: row }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
