import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, requirePerm } from "@/lib/api-auth";
import { apiError } from "@/lib/api-errors";
import {
  autoMessageRulePatchSchema,
  autoMessageRuleSchema,
  mergeAutoMessageRule,
  type AutoMessageRuleInput,
} from "@/lib/auto-messages/schemas";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "followups:write");
  if (denied) return denied;

  const id = parseInt((await params).id, 10);
  const existing = await prisma.autoMessageRule.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  }

  try {
    const patch = autoMessageRulePatchSchema.parse(await req.json());
    const merged = mergeAutoMessageRule(existing as AutoMessageRuleInput, patch);
    autoMessageRuleSchema.parse(merged);

    const scope = merged.scope;
    const rule = await prisma.autoMessageRule.update({
      where: { id },
      data: {
        ...patch,
        leadGroupId:
          scope === "group"
            ? (patch.leadGroupId ?? existing.leadGroupId)
            : null,
      },
      include: {
        leadGroup: { select: { id: true, nombre: true } },
        channel: { select: { id: true, nombre: true } },
        bot: { select: { id: true, nombre: true, slug: true } },
      },
    });
    return NextResponse.json({ data: rule });
  } catch (e) {
    return apiError(e);
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const denied = requirePerm(auth.session, "followups:write");
  if (denied) return denied;

  const id = parseInt((await params).id, 10);
  await prisma.autoMessageRule.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
