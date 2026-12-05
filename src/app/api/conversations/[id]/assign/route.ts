import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api-auth";
import { canAssignConversation, canReadConversation } from "@/lib/auth/permissions";
import { assignConversation } from "@/lib/conversations/assign";

export const dynamic = "force-dynamic";

const schema = z.object({
  userId: z.number().int().positive().nullable(),
  note: z.string().max(500).optional(),
  handedOff: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const id = parseInt((await params).id, 10);
  const conv = await prisma.conversation.findUnique({ where: { id } });
  if (!conv) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  if (!canReadConversation(auth.session, conv)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  const body = schema.parse(await req.json());
  const targetId = body.userId;

  if (!canAssignConversation(auth.session, targetId)) {
    return NextResponse.json({ error: "No puede asignar" }, { status: 403 });
  }

  const updated = await assignConversation({
    conversationId: id,
    targetUserId: targetId,
    performedBy: auth.session,
    note: body.note,
    handedOff: body.handedOff,
  });

  return NextResponse.json({ conversation: updated });
}
