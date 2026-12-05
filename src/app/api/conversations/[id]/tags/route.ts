import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import { canReadConversation } from "@/lib/auth/permissions";
import { syncTagKeys } from "@/lib/tags/sync-tag-keys";
import { apiError } from "@/lib/api-errors";
import { jsonResponse } from "@/lib/serialize-json";

export const dynamic = "force-dynamic";

const putSchema = z.object({
  tag_keys: z.array(z.string()),
});

export async function GET(
  _req: Request,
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

  const tags = await prisma.tagAssignment.findMany({
    where: { entityType: "conversation", entityId: id },
    include: { tag: { include: { category: true } } },
  });

  return jsonResponse({ tags });
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "tags:write");
  if (denied) return denied;

  const id = parseInt((await params).id, 10);
  const conv = await prisma.conversation.findUnique({ where: { id } });
  if (!conv) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  if (!canReadConversation(auth.session, conv)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  try {
    const { tag_keys } = putSchema.parse(await req.json());
    await syncTagKeys({
      entityType: "conversation",
      entityId: id,
      tagKeys: tag_keys,
      source: "manual",
      assignedByUserId: auth.session.userId,
    });

    const tags = await prisma.tagAssignment.findMany({
      where: { entityType: "conversation", entityId: id },
      include: { tag: { include: { category: true } } },
    });

    return jsonResponse({ tags });
  } catch (e) {
    return apiError(e);
  }
}
