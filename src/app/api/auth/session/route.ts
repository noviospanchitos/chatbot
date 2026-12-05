import { NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/get-session";

export async function GET() {
  const session = await getSessionFromRequest();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  return NextResponse.json({
    user: {
      id: session.userId,
      email: session.email,
      nombre: session.nombre,
      roleKeys: session.roleKeys,
      permissions: session.permissions,
    },
  });
}
