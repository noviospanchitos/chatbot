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

const patchSchema = z.object({
  slug: z.string().min(1).max(60).optional(),
  nombre: z.string().min(1).max(120).optional(),
  kapsoPhoneNumberId: z.string().min(1).max(255).optional(),
  activo: z.boolean().optional(),
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const id = parseInt((await params).id, 10);
  const channel = await prisma.channel.findUnique({
    where: { id },
    include: { channelBots: { include: { bot: true } } },
  });
  if (!channel) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  return NextResponse.json({ data: channel });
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
    const channel = await prisma.channel.update({ where: { id }, data: body });
    return NextResponse.json({ data: channel });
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
  await prisma.channel.update({ where: { id }, data: { activo: false } });
  return NextResponse.json({ ok: true });
}
