import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import type { SessionPayload } from "@/lib/auth/session";
import { apiError } from "@/lib/api-errors";

export const dynamic = "force-dynamic";

function canWrite(session: SessionPayload) {
  return hasPermission(session, "channels:write") || hasPermission(session, "*");
}

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const url = new URL(req.url);
  const all = url.searchParams.get("all") === "1";

  const channels = await prisma.channel.findMany({
    where: all ? {} : { activo: true },
    orderBy: { nombre: "asc" },
    include: {
      channelBots: {
        include: { bot: { select: { id: true, nombre: true, slug: true } } },
      },
    },
  });

  return NextResponse.json({ data: channels });
}

const createSchema = z.object({
  slug: z.string().min(1).max(60),
  nombre: z.string().min(1).max(120),
  kapsoPhoneNumberId: z.string().min(1).max(255),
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
    const channel = await prisma.channel.create({
      data: {
        slug: body.slug,
        nombre: body.nombre,
        kapsoPhoneNumberId: body.kapsoPhoneNumberId,
        activo: body.activo ?? true,
      },
    });
    return NextResponse.json({ data: channel }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
