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

const createSchema = z.object({
  categoryId: z.number().int(),
  key: z.string().min(1).max(120),
  nombre: z.string().min(1).max(160),
  descripcion: z.string().optional().nullable(),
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
    const tag = await prisma.tag.create({
      data: {
        categoryId: body.categoryId,
        key: body.key,
        nombre: body.nombre,
        descripcion: body.descripcion ?? null,
        activo: body.activo ?? true,
      },
    });
    return NextResponse.json({ data: tag }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
