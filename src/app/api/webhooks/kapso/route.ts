import { NextResponse } from "next/server";
import { extractKapsoMessageInfo, isInbound } from "@/lib/kapso/parse-webhook";
import { ingestInboundKapsoMessage } from "@/lib/messages/ingest-inbound";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const response = NextResponse.json({ ok: true });

  if (!isInbound(body)) {
    return response;
  }

  const parsed = extractKapsoMessageInfo(body);

  setImmediate(() => {
    ingestInboundKapsoMessage(parsed).catch((e) => {
      console.error("[webhook/kapso]", e);
    });
  });

  return response;
}
