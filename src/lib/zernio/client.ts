import { OUTSIDE_WINDOW_MESSAGE, WhatsAppApiError } from "@/lib/whatsapp/errors";

const ZERNIO_BASE_URL = "https://zernio.com/api/v1";
/** Si Zernio no contesta en este tiempo, se corta: así un Zernio caído no congela el bot. */
const REQUEST_TIMEOUT_MS = 15_000;

export function getZernioApiKey(): string | null {
  return process.env.ZERNIO_API_KEY?.trim() || null;
}

export class ZernioApiError extends WhatsAppApiError {
  constructor(message: string, statusCode: number, outsideWindow = false) {
    super(message, statusCode, outsideWindow);
    this.name = "ZernioApiError";
  }
}

function isOutsideWindow(raw: unknown, status: number): boolean {
  if (status !== 403 && status !== 400) return false;
  const text = JSON.stringify(raw ?? "").toLowerCase();
  // Meta: 131047 = re-engagement (fuera de las 24 h)
  return text.includes("131047") || text.includes("24-hour") || text.includes("24 hour") || text.includes("re-engagement");
}

function errorMessage(raw: unknown, status: number): string {
  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    if (typeof o.error === "string" && o.error.trim()) return o.error.trim();
    if (o.error && typeof o.error === "object") {
      const m = (o.error as Record<string, unknown>).message;
      if (typeof m === "string" && m.trim()) return m.trim();
    }
    if (typeof o.message === "string" && o.message.trim()) return o.message.trim();
  }
  return `Error de Zernio (${status})`;
}

export async function zernioPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const key = getZernioApiKey();
  if (!key) throw new ZernioApiError("ZERNIO_API_KEY no configurada", 500);

  let res: Response;
  try {
    res = await fetch(`${ZERNIO_BASE_URL}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (e) {
    const timedOut = e instanceof Error && e.name === "TimeoutError";
    throw new ZernioApiError(timedOut ? "Zernio no respondió a tiempo" : "No se pudo conectar con Zernio", 503);
  }

  const raw = await res.json().catch(() => ({}));
  if (!res.ok) {
    const outside = isOutsideWindow(raw, res.status);
    throw new ZernioApiError(outside ? OUTSIDE_WINDOW_MESSAGE : errorMessage(raw, res.status), res.status, outside);
  }
  return raw as T;
}
