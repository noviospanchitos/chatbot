import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import { canReadConversation } from "@/lib/auth/permissions";
import { jsonResponse } from "@/lib/serialize-json";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  status: z.enum(["open", "closed", "archived"]).optional(),
  agentStatus: z.enum(["ON", "OFF"]).optional(),
  handedOff: z.boolean().optional(),
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const id = parseInt((await params).id, 10);
  const conv = await prisma.conversation.findUnique({
    where: { id },
    include: {
      persona: true,
      channel: true,
      bot: true,
      assignedUser: { select: { id: true, nombre: true, email: true } },
    },
  });

  if (!conv) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  if (!canReadConversation(auth.session, conv)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  const tags = await prisma.tagAssignment.findMany({
    where: { entityType: "conversation", entityId: id },
    include: { tag: { include: { category: true } } },
  });

  return jsonResponse({ conversation: conv, tags });
}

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

  const body = patchSchema.parse(await req.json());

  if (body.agentStatus !== undefined) {
    const denied = requirePerm(auth.session, "conversations:reply");
    if (denied) return denied;
  }

  const updated = await prisma.conversation.update({
    where: { id },
    data: body,
    include: {
      persona: true,
      channel: true,
      bot: true,
      assignedUser: { select: { id: true, nombre: true, email: true } },
    },
  });

  return jsonResponse({ conversation: updated });
}
