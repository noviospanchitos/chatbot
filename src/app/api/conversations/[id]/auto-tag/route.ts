import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import { canReadConversation } from "@/lib/auth/permissions";
import { autoTagConversation } from "@/lib/tags/auto-tag";

export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "tags:auto");
  if (denied) return denied;

  const id = parseInt((await params).id, 10);
  const conv = await prisma.conversation.findUnique({ where: { id } });
  if (!conv) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  if (!canReadConversation(auth.session, conv)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  try {
    const result = await autoTagConversation({
      conversationId: id,
      triggeredByUserId: auth.session.userId,
    });
    return NextResponse.json(result);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
