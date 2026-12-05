import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import { apiError } from "@/lib/api-errors";
import { assignBotSchema } from "@/lib/auto-messages/schemas";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const deniedWrite = requirePerm(auth.session, "lead_groups:write");
  if (deniedWrite) return deniedWrite;
  const deniedBot = requirePerm(auth.session, "bots:write");
  if (deniedBot) return deniedBot;

  const leadGroupId = parseInt((await params).id, 10);

  try {
    const { botId } = assignBotSchema.parse(await req.json());

    const [group, bot] = await Promise.all([
      prisma.leadGroup.findUnique({
        where: { id: leadGroupId },
        include: { members: { select: { personaId: true } } },
      }),
      prisma.bot.findUnique({ where: { id: botId } }),
    ]);

    if (!group) {
      return NextResponse.json({ error: "Grupo no encontrado" }, { status: 404 });
    }
    if (!bot || !bot.activo) {
      return NextResponse.json({ error: "Bot no encontrado o inactivo" }, { status: 400 });
    }

    const personaIds = group.members.map((m) => m.personaId);
    const openConversations =
      personaIds.length > 0
        ? await prisma.conversation.findMany({
            where: {
              personaId: { in: personaIds },
              status: "open",
            },
          })
        : [];

    await prisma.$transaction(async (tx) => {
      await tx.leadGroup.update({
        where: { id: leadGroupId },
        data: { defaultBotId: botId },
      });

      for (const conv of openConversations) {
        if (conv.botId === botId) continue;
        await tx.conversationBotHistory.create({
          data: {
            conversationId: conv.id,
            fromBotId: conv.botId,
            toBotId: botId,
            source: "manual",
          },
        });
        await tx.conversation.update({
          where: { id: conv.id },
          data: {
            botId,
            botAssignmentSource: "manual",
            botAssignedAt: new Date(),
          },
        });
      }
    });

    return NextResponse.json({
      ok: true,
      updatedConversations: openConversations.filter((c) => c.botId !== botId).length,
      defaultBotId: botId,
    });
  } catch (e) {
    return apiError(e);
  }
}
