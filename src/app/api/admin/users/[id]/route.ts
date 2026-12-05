import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import type { SessionPayload } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/password";
import { apiError } from "@/lib/api-errors";

export const dynamic = "force-dynamic";

function canWrite(session: SessionPayload) {
  return hasPermission(session, "users:write") || hasPermission(session, "*");
}

const patchSchema = z.object({
  nombre: z.string().min(1).optional(),
  email: z.string().email().optional(),
  telefono: z.string().optional().nullable(),
  password: z.string().min(6).optional(),
  estado: z.enum(["ACTIVO", "INACTIVO", "BAJA"]).optional(),
  roleIds: z.array(z.number().int()).optional(),
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const id = parseInt((await params).id, 10);
  const user = await prisma.user.findUnique({
    where: { id },
    include: { userRoles: { include: { role: true } } },
  });
  if (!user) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  return NextResponse.json({
    data: {
      id: user.id,
      nombre: user.nombre,
      email: user.email,
      telefono: user.telefono,
      estado: user.estado,
      roleIds: user.userRoles.map((ur) => ur.roleId),
      roles: user.userRoles.map((ur) => ur.role),
    },
  });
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

    const data: {
      nombre?: string;
      email?: string;
      telefono?: string | null;
      passwordHash?: string;
      estado?: "ACTIVO" | "INACTIVO" | "BAJA";
    } = {};

    if (body.nombre) data.nombre = body.nombre;
    if (body.email) data.email = body.email.toLowerCase();
    if (body.telefono !== undefined) data.telefono = body.telefono;
    if (body.estado) data.estado = body.estado;
    if (body.password) data.passwordHash = await hashPassword(body.password);

    await prisma.user.update({ where: { id }, data });

    if (body.roleIds) {
      await prisma.userRole.deleteMany({ where: { userId: id } });
      if (body.roleIds.length) {
        await prisma.userRole.createMany({
          data: body.roleIds.map((roleId) => ({ userId: id, roleId })),
        });
      }
    }

    const user = await prisma.user.findUnique({
      where: { id },
      include: { userRoles: { include: { role: true } } },
    });

    return NextResponse.json({ data: user });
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
  if (id === auth.session.userId) {
    return NextResponse.json({ error: "No podés desactivarte a vos mismo" }, { status: 400 });
  }

  await prisma.user.update({ where: { id }, data: { estado: "BAJA" } });
  return NextResponse.json({ ok: true });
}
