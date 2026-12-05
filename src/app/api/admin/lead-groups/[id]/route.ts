import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import type { SessionPayload } from "@/lib/auth/session";
import { apiError } from "@/lib/api-errors";
import { leadGroupSchema } from "@/lib/auto-messages/schemas";

export const dynamic = "force-dynamic";

function canRead(session: SessionPayload) {
  return (
    hasPermission(session, "lead_groups:read") ||
    hasPermission(session, "lead_groups:write") ||
    hasPermission(session, "*")
  );
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!canRead(auth.session)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  const id = parseInt((await params).id, 10);
  const group = await prisma.leadGroup.findUnique({
    where: { id },
    include: {
      defaultBot: { select: { id: true, nombre: true, slug: true } },
      _count: { select: { members: true } },
    },
  });
  if (!group) {
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }

  return NextResponse.json({ data: group });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "lead_groups:write");
  if (denied) return denied;

  const id = parseInt((await params).id, 10);

  try {
    const body = leadGroupSchema.partial().parse(await req.json());
    const group = await prisma.leadGroup.update({
      where: { id },
      data: body,
      include: {
        defaultBot: { select: { id: true, nombre: true, slug: true } },
        _count: { select: { members: true } },
      },
    });
    return NextResponse.json({ data: group });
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

  const denied = requirePerm(auth.session, "lead_groups:write");
  if (denied) return denied;

  const id = parseInt((await params).id, 10);
  await prisma.leadGroup.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
