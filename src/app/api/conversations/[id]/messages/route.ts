import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import { canReadConversation, canSendMessage } from "@/lib/auth/permissions";
import { sendKapsoTextMessage } from "@/lib/kapso/send-message";
import { jsonResponse } from "@/lib/serialize-json";
import { apiError } from "@/lib/api-errors";

export const dynamic = "force-dynamic";

export async function GET(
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

  const url = new URL(req.url);
  const limit = Math.min(100, parseInt(url.searchParams.get("limit") || "50", 10));

  const messages = await prisma.message.findMany({
    where: { conversationId: id },
    orderBy: { sentAt: "asc" },
    take: limit,
    include: {
      senderUser: { select: { id: true, nombre: true } },
    },
  });

  return jsonResponse({ data: messages });
}

const postSchema = z.object({ text: z.string().min(1).max(4096) });

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "messages:send");
  if (denied) return denied;

  const id = parseInt((await params).id, 10);
  const conv = await prisma.conversation.findUnique({
    where: { id },
    include: { persona: true, channel: true },
  });
  if (!conv) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  if (!canReadConversation(auth.session, conv)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }
  if (!canSendMessage(auth.session, conv)) {
    return NextResponse.json({ error: "No puede enviar en esta conversación" }, { status: 403 });
  }
  if (!conv.persona.telefono) {
    return NextResponse.json({ error: "Persona sin teléfono" }, { status: 400 });
  }

  try {
    const { text } = postSchema.parse(await req.json());

    const { wamid } = await sendKapsoTextMessage({
      phoneNumberId: conv.channel.kapsoPhoneNumberId,
      to: conv.persona.telefono,
      text,
    });

    const now = new Date();
    const message = await prisma.message.create({
      data: {
        conversationId: id,
        direction: "outbound",
        senderType: "human_agent",
        senderUserId: auth.session.userId,
        type: "text",
        body: text,
        kapsoWamid: wamid,
        sentAt: now,
      },
    });

    await prisma.conversation.update({
      where: { id },
      data: {
        lastMessageText: text.slice(0, 500),
        lastMessageAt: now,
        lastOutboundAt: now,
        agentStatus: "OFF",
      },
    });

    const { syncConversationMessageTimes } = await import(
      "@/lib/auto-messages/sync-message-times"
    );
    await syncConversationMessageTimes(id).catch(() => {});

    return jsonResponse({ message });
  } catch (e) {
    return apiError(e);
  }
}
