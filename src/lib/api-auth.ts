import { NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/get-session";
import { hasPermission } from "@/lib/auth/permissions";
import type { SessionPayload } from "@/lib/auth/session";

export async function requireSession(): Promise<
  { session: SessionPayload } | NextResponse
> {
  const session = await getSessionFromRequest();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return { session };
}

export function requirePerm(
  session: SessionPayload,
  permission: string
): NextResponse | null {
  if (!hasPermission(session, permission)) {
    return NextResponse.json({ error: "Prohibido" }, { status: 403 });
  }
  return null;
}
