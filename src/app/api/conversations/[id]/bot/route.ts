import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import { canReadConversation } from "@/lib/auth/permissions";

export const dynamic = "force-dynamic";

const schema = z.object({ botId: z.number().int().positive() });

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "bots:write");
  if (denied) return denied;

  const id = parseInt((await params).id, 10);
  const conv = await prisma.conversation.findUnique({ where: { id } });
  if (!conv) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  if (!canReadConversation(auth.session, conv)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  const { botId } = schema.parse(await req.json());

  await prisma.$transaction([
    prisma.conversationBotHistory.create({
      data: {
        conversationId: id,
        fromBotId: conv.botId,
        toBotId: botId,
        source: "manual",
      },
    }),
    prisma.conversation.update({
      where: { id },
      data: {
        botId,
        botAssignmentSource: "manual",
        botAssignedAt: new Date(),
      },
    }),
  ]);

  const updated = await prisma.conversation.findUnique({
    where: { id },
    include: { bot: true },
  });

  return NextResponse.json({ conversation: updated });
}
