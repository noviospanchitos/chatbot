import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api-auth";
import { hasPermission } from "@/lib/auth/permissions";
import { syncBotCatalog } from "@/lib/catalog/sync";

export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!hasPermission(auth.session, "bots:write") && !hasPermission(auth.session, "*")) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }

  const id = parseInt((await params).id, 10);
  const result = await syncBotCatalog(id);
  if (!result.ok) {
    return NextResponse.json({ error: result.error, ...result }, { status: 422 });
  }
  return NextResponse.json({ data: result });
}
