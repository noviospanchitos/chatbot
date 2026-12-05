import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import type { SessionPayload } from "@/lib/auth/session";
import { apiError } from "@/lib/api-errors";

export const dynamic = "force-dynamic";

function canWrite(session: SessionPayload) {
  return hasPermission(session, "tags:write") || hasPermission(session, "*");
}

export async function GET() {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const categories = await prisma.tagCategory.findMany({
    orderBy: { nombre: "asc" },
    include: { tags: { orderBy: { nombre: "asc" } } },
  });

  return NextResponse.json({ data: categories });
}

const createSchema = z.object({
  key: z.string().min(1).max(60),
  nombre: z.string().min(1).max(120),
  descripcion: z.string().optional().nullable(),
  scope: z.enum(["conversation", "persona", "both"]),
  cardinality: z.enum(["single", "multiple"]),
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
    const cat = await prisma.tagCategory.create({
      data: {
        key: body.key,
        nombre: body.nombre,
        descripcion: body.descripcion ?? null,
        scope: body.scope,
        cardinality: body.cardinality,
        activo: body.activo ?? true,
      },
    });
    return NextResponse.json({ data: cat }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
