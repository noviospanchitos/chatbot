import { NextResponse } from "next/server";
import { extractKapsoMessageInfo, isInbound } from "@/lib/kapso/parse-webhook";
import { ingestInboundKapsoMessage } from "@/lib/messages/ingest-inbound";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const response = NextResponse.json({ ok: true });

  if (!isInbound(body)) {
    const message = body.message as { kapso?: { direction?: string } } | undefined;
    console.log(
      `[webhook/kapso] ignorado (no inbound): keys=${Object.keys(body).join(",")} direction=${message?.kapso?.direction ?? "-"}`
    );
    return response;
  }

  const parsed = extractKapsoMessageInfo(body);

  setImmediate(() => {
    ingestInboundKapsoMessage(parsed)
      .then((result) => {
        console.log(
          `[webhook/kapso] phoneNumberId=${parsed.phoneNumberId ?? "-"} resultado=${JSON.stringify(result)}`
        );
      })
      .catch((e) => {
        console.error(`[webhook/kapso] phoneNumberId=${parsed.phoneNumberId ?? "-"} error:`, e);
      });
  });

  return response;
}
