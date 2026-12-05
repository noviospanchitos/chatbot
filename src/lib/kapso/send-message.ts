import { KAPSO_BASE_URL, kapsoHeaders } from "./client";
import { extractKapsoErrorMessage, KapsoApiError } from "./errors";

export async function sendKapsoTextMessage(params: {
  phoneNumberId: string;
  to: string;
  text: string;
}): Promise<{ wamid: string | null; raw: unknown }> {
  const toDigits = String(params.to).replace(/\D/g, "");
  const res = await fetch(`${KAPSO_BASE_URL}/${params.phoneNumberId}/messages`, {
    method: "POST",
    headers: kapsoHeaders(),
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: toDigits,
      type: "text",
      text: { body: params.text },
    }),
  });

  const raw = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new KapsoApiError(extractKapsoErrorMessage(raw, res.status), res.status);
  }

  const data = raw as {
    messages?: Array<{ id?: string }>;
    message_id?: string;
    data?: { messages?: Array<{ id?: string }> };
  };
  const wamid =
    data.messages?.[0]?.id ||
    data.message_id ||
    data.data?.messages?.[0]?.id ||
    null;

  return { wamid: wamid ? String(wamid) : null, raw };
}
