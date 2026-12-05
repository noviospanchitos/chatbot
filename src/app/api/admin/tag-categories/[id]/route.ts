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

const patchSchema = z.object({
  key: z.string().min(1).max(60).optional(),
  nombre: z.string().min(1).max(120).optional(),
  descripcion: z.string().optional().nullable(),
  scope: z.enum(["conversation", "persona", "both"]).optional(),
  cardinality: z.enum(["single", "multiple"]).optional(),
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
    const cat = await prisma.tagCategory.update({ where: { id }, data: body });
    return NextResponse.json({ data: cat });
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
  await prisma.tagCategory.update({ where: { id }, data: { activo: false } });
  return NextResponse.json({ ok: true });
}
