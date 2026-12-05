import { NextResponse } from "next/server";
import { runAutoMessagesJob } from "@/lib/auto-messages/run-job";
import { verifyCronSecret } from "@/lib/auto-messages/verify-cron";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const result = await runAutoMessagesJob();
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    console.error("[cron/auto-messages]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Error interno" },
      { status: 500 }
    );
  }
}
