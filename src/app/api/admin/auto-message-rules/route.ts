import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import type { SessionPayload } from "@/lib/auth/session";
import { apiError } from "@/lib/api-errors";
import { autoMessageRuleSchema } from "@/lib/auto-messages/schemas";

export const dynamic = "force-dynamic";

function canRead(session: SessionPayload) {
  return (
    hasPermission(session, "followups:read") ||
    hasPermission(session, "followups:write") ||
    hasPermission(session, "*")
  );
}

export async function GET() {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!canRead(auth.session)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  const rules = await prisma.autoMessageRule.findMany({
    orderBy: [{ orden: "asc" }, { id: "asc" }],
    include: {
      leadGroup: { select: { id: true, nombre: true } },
      channel: { select: { id: true, nombre: true } },
      bot: { select: { id: true, nombre: true, slug: true } },
    },
  });

  return NextResponse.json({ data: rules });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "followups:write");
  if (denied) return denied;

  try {
    const body = autoMessageRuleSchema.parse(await req.json());
    const rule = await prisma.autoMessageRule.create({
      data: {
        nombre: body.nombre,
        activo: body.activo ?? true,
        orden: body.orden ?? 1,
        scope: body.scope,
        leadGroupId: body.scope === "group" ? body.leadGroupId! : null,
        channelId: body.channelId ?? null,
        delayMinutes: body.delayMinutes,
        contentMode: body.contentMode,
        messageTemplate: body.messageTemplate ?? null,
        aiPromptAddon: body.aiPromptAddon ?? null,
        botId: body.botId ?? null,
      },
      include: {
        leadGroup: { select: { id: true, nombre: true } },
        channel: { select: { id: true, nombre: true } },
        bot: { select: { id: true, nombre: true, slug: true } },
      },
    });
    return NextResponse.json({ data: rule }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
