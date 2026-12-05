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

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!canRead(auth.session)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  const url = new URL(req.url);
  const all = url.searchParams.get("all") === "1";
  const include = {
    defaultBot: { select: { id: true, nombre: true, slug: true } },
    _count: { select: { members: true } },
  } as const;

  if (all) {
    const groups = await prisma.leadGroup.findMany({
      orderBy: { nombre: "asc" },
      include,
    });
    return NextResponse.json({ data: groups });
  }

  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const limit = Math.min(50, parseInt(url.searchParams.get("limit") || "25", 10));

  const [total, groups] = await Promise.all([
    prisma.leadGroup.count(),
    prisma.leadGroup.findMany({
      orderBy: { nombre: "asc" },
      include,
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return NextResponse.json({ total, page, limit, data: groups });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "lead_groups:write");
  if (denied) return denied;

  try {
    const body = leadGroupSchema.parse(await req.json());
    const group = await prisma.leadGroup.create({
      data: {
        nombre: body.nombre,
        descripcion: body.descripcion ?? null,
        activo: body.activo ?? true,
        defaultBotId: body.defaultBotId ?? null,
      },
      include: {
        defaultBot: { select: { id: true, nombre: true, slug: true } },
        _count: { select: { members: true } },
      },
    });
    return NextResponse.json({ data: group }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
