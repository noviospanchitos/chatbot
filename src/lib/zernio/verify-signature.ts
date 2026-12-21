import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Webhook v1 de Zernio: `X-Zernio-Signature` = HMAC-SHA256 en hex del cuerpo crudo,
 * usando el secreto tal cual está guardado (texto, sin decodificar).
 * Si no hay secreto configurado, se rechaza todo (falla cerrado, nunca abierto).
 */
export function isValidZernioSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.ZERNIO_WEBHOOK_SECRET?.trim();
  if (!secret || !signature) return false;

  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  const received = Buffer.from(signature.trim().replace(/^sha256=/i, ""), "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
