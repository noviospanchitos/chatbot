import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth/password";
import { buildSessionForUser, setSessionCookie } from "@/lib/auth/get-session";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = schema.parse(await req.json());
    const user = await prisma.user.findUnique({
      where: { email: body.email.toLowerCase(), estado: "ACTIVO" },
    });
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      return NextResponse.json({ error: "Credenciales inválidas" }, { status: 401 });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const session = await buildSessionForUser(user.id);
    if (!session) {
      return NextResponse.json({ error: "Usuario sin roles" }, { status: 403 });
    }

    const { exp: _e, ...payload } = session;
    await setSessionCookie(payload);

    return NextResponse.json({
      user: {
        id: payload.userId,
        email: payload.email,
        nombre: payload.nombre,
        roleKeys: payload.roleKeys,
      },
    });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    }
    console.error(e);
    return NextResponse.json({ error: "Error de login" }, { status: 500 });
  }
}
