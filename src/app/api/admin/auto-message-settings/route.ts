import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import type { SessionPayload } from "@/lib/auth/session";
import { apiError } from "@/lib/api-errors";
import { autoMessageSettingsSchema } from "@/lib/auto-messages/schemas";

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

  const settings = await prisma.autoMessageSettings.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      enabled: true,
      pauseOnHandoff: true,
      requireAgentOn: false,
    },
    update: {},
  });

  return NextResponse.json({ data: settings });
}

export async function PATCH(req: Request) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "followups:write");
  if (denied) return denied;

  try {
    const body = autoMessageSettingsSchema.parse(await req.json());
    const settings = await prisma.autoMessageSettings.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        enabled: body.enabled ?? false,
        pauseOnHandoff: body.pauseOnHandoff ?? true,
        requireAgentOn: body.requireAgentOn ?? false,
      },
      update: body,
    });
    return NextResponse.json({ data: settings });
  } catch (e) {
    return apiError(e);
  }
}
