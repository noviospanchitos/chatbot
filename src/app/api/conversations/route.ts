import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import type { Prisma } from "@prisma/client";
import { HANDOFF_CATEGORY_KEY } from "@/lib/bots/handoff";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  const { session } = auth;

  const denied = requirePerm(session, "conversations:read_assigned");
  if (denied && !hasPermission(session, "conversations:read_all")) return denied;

  const url = new URL(req.url);
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const limit = Math.min(50, parseInt(url.searchParams.get("limit") || "25", 10));
  const channelId = url.searchParams.get("channelId");
  const status = url.searchParams.get("status");
  const assigned = url.searchParams.get("assigned");
  const q = url.searchParams.get("q")?.trim();

  const where: Prisma.ConversationWhereInput = {};

  if (channelId) where.channelId = parseInt(channelId, 10);
  if (status === "open" || status === "closed" || status === "archived") {
    where.status = status;
  }

  if (assigned === "me") {
    where.assignedUserId = session.userId;
  } else if (assigned === "unassigned") {
    where.assignedUserId = null;
  } else if (assigned?.startsWith("user:")) {
    const uid = parseInt(assigned.slice(5), 10);
    if (!isNaN(uid)) where.assignedUserId = uid;
  } else if (!hasPermission(session, "conversations:read_all")) {
    where.OR = [{ assignedUserId: session.userId }, { assignedUserId: null }];
  }

  if (q) {
    where.persona = {
      OR: [
        { nombre: { contains: q } },
        { telefono: { contains: q.replace(/\D/g, "") } },
      ],
    };
  }

  // Pendientes para el equipo: conversaciones con etiquetas de la categoría "pendiente_equipo"
  if (url.searchParams.get("pending") === "1") {
    const pendingIds = (
      await prisma.tagAssignment.findMany({
        where: {
          entityType: "conversation",
          tag: { category: { key: HANDOFF_CATEGORY_KEY } },
        },
        select: { entityId: true },
      })
    ).map((a) => a.entityId);
    where.id = { in: pendingIds };
  }

  const [total, rows] = await Promise.all([
    prisma.conversation.count({ where }),
    prisma.conversation.findMany({
      where,
      include: {
        persona: true,
        channel: true,
        bot: { select: { id: true, nombre: true, slug: true } },
        assignedUser: { select: { id: true, nombre: true, email: true } },
      },
      orderBy: [{ lastMessageAt: "desc" }, { updatedAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  const pendingRows = await prisma.tagAssignment.findMany({
    where: {
      entityType: "conversation",
      entityId: { in: rows.map((r) => r.id) },
      tag: { category: { key: HANDOFF_CATEGORY_KEY } },
    },
    select: { entityId: true, tag: { select: { nombre: true } } },
  });
  const pendingByConversation = new Map<number, string[]>();
  for (const p of pendingRows) {
    pendingByConversation.set(p.entityId, [...(pendingByConversation.get(p.entityId) ?? []), p.tag.nombre]);
  }

  return NextResponse.json({
    total,
    page,
    limit,
    data: rows.map((r) => ({ ...r, pendientes: pendingByConversation.get(r.id) ?? [] })),
  });
}
