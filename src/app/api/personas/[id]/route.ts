import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api-auth";
import { jsonResponse } from "@/lib/serialize-json";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const id = parseInt((await params).id, 10);
  const persona = await prisma.persona.findUnique({
    where: { id },
    include: {
      conversations: {
        orderBy: { lastMessageAt: "desc" },
        take: 20,
        include: { channel: true, bot: true, assignedUser: true },
      },
    },
  });

  if (!persona) return NextResponse.json({ error: "No encontrada" }, { status: 404 });

  const tags = await prisma.tagAssignment.findMany({
    where: { entityType: "persona", entityId: id },
    include: { tag: true },
  });

  return jsonResponse({ persona, tags });
}
