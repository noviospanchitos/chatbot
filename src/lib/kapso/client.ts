const KAPSO_BASE_URL = "https://api.kapso.ai/meta/whatsapp/v24.0";

export function getKapsoApiKey(): string | null {
  return process.env.KAPSO_API_KEY?.trim() || null;
}

export function kapsoHeaders() {
  const key = getKapsoApiKey();
  if (!key) throw new Error("KAPSO_API_KEY no configurada");
  return {
    "X-API-Key": key,
    "Content-Type": "application/json",
  };
}

export { KAPSO_BASE_URL };
