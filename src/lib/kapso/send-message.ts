import { KAPSO_BASE_URL, kapsoHeaders } from "./client";
import { extractKapsoErrorMessage, KapsoApiError } from "./errors";

async function postKapsoMessage(
  phoneNumberId: string,
  payload: Record<string, unknown>
): Promise<{ wamid: string | null; raw: unknown }> {
  const res = await fetch(`${KAPSO_BASE_URL}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: kapsoHeaders(),
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      ...payload,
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

export async function sendKapsoTextMessage(params: {
  phoneNumberId: string;
  to: string;
  text: string;
}): Promise<{ wamid: string | null; raw: unknown }> {
  return postKapsoMessage(params.phoneNumberId, {
    to: String(params.to).replace(/\D/g, ""),
    type: "text",
    text: { body: params.text },
  });
}

/** Imagen por URL pública (WhatsApp acepta JPG o PNG, hasta 5 MB). */
export async function sendKapsoImageMessage(params: {
  phoneNumberId: string;
  to: string;
  imageUrl: string;
  caption?: string;
}): Promise<{ wamid: string | null; raw: unknown }> {
  return postKapsoMessage(params.phoneNumberId, {
    to: String(params.to).replace(/\D/g, ""),
    type: "image",
    image: {
      link: params.imageUrl,
      ...(params.caption ? { caption: params.caption } : {}),
    },
  });
}
