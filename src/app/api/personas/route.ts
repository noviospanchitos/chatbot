import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "personas:read");
  if (denied) return denied;

  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim() || "";
  const limit = Math.min(50, parseInt(url.searchParams.get("limit") || "20", 10));
  const excludeLeadGroupId = url.searchParams.get("excludeLeadGroupId");

  const where: Prisma.PersonaWhereInput =
    q.length > 0
      ? {
          OR: [
            { nombre: { contains: q } },
            { telefono: { contains: q } },
            { email: { contains: q } },
          ],
        }
      : {};

  const excludeGroupId = excludeLeadGroupId ? parseInt(excludeLeadGroupId, 10) : NaN;
  if (!isNaN(excludeGroupId)) {
    where.leadGroupMembers = { none: { leadGroupId: excludeGroupId } };
  }

  const personas = await prisma.persona.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: limit,
    select: {
      id: true,
      telefono: true,
      nombre: true,
      email: true,
      estado: true,
    },
  });

  return NextResponse.json({ data: personas });
}
