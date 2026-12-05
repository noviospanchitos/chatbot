import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import type { SessionPayload } from "@/lib/auth/session";
import { apiError } from "@/lib/api-errors";
import { leadGroupMemberSchema } from "@/lib/auto-messages/schemas";

export const dynamic = "force-dynamic";

function canRead(session: SessionPayload) {
  return (
    hasPermission(session, "lead_groups:read") ||
    hasPermission(session, "lead_groups:write") ||
    hasPermission(session, "*")
  );
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!canRead(auth.session)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  const leadGroupId = parseInt((await params).id, 10);
  const url = new URL(req.url);
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const limit = Math.min(50, parseInt(url.searchParams.get("limit") || "25", 10));

  const where = { leadGroupId };

  const [total, members] = await Promise.all([
    prisma.leadGroupMember.count({ where }),
    prisma.leadGroupMember.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        persona: {
          select: { id: true, telefono: true, nombre: true, email: true, estado: true },
        },
      },
    }),
  ]);

  return NextResponse.json({ total, page, limit, data: members });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "lead_groups:write");
  if (denied) return denied;

  const leadGroupId = parseInt((await params).id, 10);
  const group = await prisma.leadGroup.findUnique({ where: { id: leadGroupId } });
  if (!group) {
    return NextResponse.json({ error: "Grupo no encontrado" }, { status: 404 });
  }

  try {
    const body = leadGroupMemberSchema.parse(await req.json());
    const persona = await prisma.persona.findUnique({ where: { id: body.personaId } });
    if (!persona) {
      return NextResponse.json({ error: "Persona no encontrada" }, { status: 404 });
    }

    const member = await prisma.leadGroupMember.upsert({
      where: {
        leadGroupId_personaId: { leadGroupId, personaId: body.personaId },
      },
      create: { leadGroupId, personaId: body.personaId },
      update: {},
      include: {
        persona: {
          select: { id: true, telefono: true, nombre: true, email: true, estado: true },
        },
      },
    });

    return NextResponse.json({ data: member }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "lead_groups:write");
  if (denied) return denied;

  const leadGroupId = parseInt((await params).id, 10);
  const url = new URL(req.url);
  const personaId = parseInt(url.searchParams.get("personaId") || "", 10);
  if (!personaId) {
    return NextResponse.json({ error: "personaId requerido" }, { status: 400 });
  }

  await prisma.leadGroupMember.deleteMany({
    where: { leadGroupId, personaId },
  });

  return NextResponse.json({ ok: true });
}
