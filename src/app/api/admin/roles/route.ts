import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!hasPermission(auth.session, "roles:read") && !hasPermission(auth.session, "*")) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  const roles = await prisma.role.findMany({
    where: { estado: "ACTIVO" },
    orderBy: { nombre: "asc" },
  });

  return NextResponse.json({ data: roles });
}
