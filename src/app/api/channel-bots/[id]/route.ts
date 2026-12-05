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

const patchSchema = z.object({
  weight: z.number().int().min(1).optional(),
  experimentSlug: z.string().max(80).optional().nullable(),
  activo: z.boolean().optional(),
});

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
    const row = await prisma.channelBot.update({
      where: { id },
      data: body,
      include: { channel: true, bot: true },
    });
    return NextResponse.json({ data: row });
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
  await prisma.channelBot.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
