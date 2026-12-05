import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import { hashPassword } from "@/lib/auth/password";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!hasPermission(auth.session, "users:read") && !hasPermission(auth.session, "*")) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    include: { userRoles: { include: { role: true } } },
    orderBy: { nombre: "asc" },
  });

  return NextResponse.json({
    data: users.map((u) => ({
      id: u.id,
      nombre: u.nombre,
      email: u.email,
      telefono: u.telefono,
      estado: u.estado,
      roles: u.userRoles.map((ur) => ur.role),
    })),
  });
}

const createSchema = z.object({
  nombre: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  telefono: z.string().optional(),
  roleIds: z.array(z.number().int()).optional(),
});

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!hasPermission(auth.session, "users:write") && !hasPermission(auth.session, "*")) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  const body = createSchema.parse(await req.json());
  const passwordHash = await hashPassword(body.password);

  const user = await prisma.user.create({
    data: {
      nombre: body.nombre,
      email: body.email.toLowerCase(),
      telefono: body.telefono || null,
      passwordHash,
      estado: "ACTIVO",
    },
  });

  if (body.roleIds?.length) {
    await prisma.userRole.createMany({
      data: body.roleIds.map((roleId) => ({ userId: user.id, roleId })),
      skipDuplicates: true,
    });
  }

  return NextResponse.json({ user: { id: user.id, email: user.email } }, { status: 201 });
}
