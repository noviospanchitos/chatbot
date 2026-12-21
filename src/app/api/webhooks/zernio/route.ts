import { NextResponse } from "next/server";
import { isValidZernioSignature } from "@/lib/zernio/verify-signature";
import { extractZernioMessageInfo, isZernioWhatsAppInbound } from "@/lib/zernio/parse-webhook";
import { ingestInboundKapsoMessage } from "@/lib/messages/ingest-inbound";

export const dynamic = "force-dynamic";

/** Para logs: solo letras, números y guiones, y corto (evita log injection). */
const safe = (v: unknown) => String(v ?? "-").replace(/[^\w.-]/g, "").slice(0, 80) || "-";

export async function POST(req: Request) {
  // 1) La firma se verifica sobre el cuerpo CRUDO, antes de leer el JSON
  const rawBody = await req.text();
  if (!isValidZernioSignature(rawBody, req.headers.get("x-zernio-signature"))) {
    console.warn(`[webhook/zernio] firma inválida evento=${safe(req.headers.get("x-zernio-event-id"))}`);
    return NextResponse.json({ error: "firma inválida" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const eventId = safe(body.id);

  // 2) Solo nos interesan mensajes nuevos de clientes por WhatsApp
  if (!isZernioWhatsAppInbound(body)) {
    console.log(`[webhook/zernio] ignorado evento=${eventId} tipo=${safe(body.event)}`);
    return NextResponse.json({ ok: true });
  }

  const parsed = extractZernioMessageInfo(body);

  // 3) Guardamos el mensaje ANTES de contestar: si falla, devolvemos 500 y Zernio reintenta
  // (hasta 7 veces). El id único del mensaje evita que un reintento lo guarde dos veces.
  // La respuesta de la IA es lenta y va en segundo plano (Zernio pide contestar en < 5 s).
  try {
    const result = await ingestInboundKapsoMessage(parsed, { replyInBackground: true });
    console.log(`[webhook/zernio] evento=${eventId} cuenta=${safe(parsed.phoneNumberId)} resultado=${JSON.stringify(result)}`);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(`[webhook/zernio] evento=${eventId} error:`, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "error interno" }, { status: 500 });
  }
}
