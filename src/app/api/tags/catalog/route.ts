import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const categories = await prisma.tagCategory.findMany({
    where: { activo: true },
    include: { tags: { where: { activo: true }, orderBy: { nombre: "asc" } } },
    orderBy: { nombre: "asc" },
  });

  return NextResponse.json({ categories });
}
