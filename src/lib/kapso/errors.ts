export class KapsoApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = "KapsoApiError";
  }
}

function translateKapsoMessage(msg: string): string {
  if (msg.includes("24-hour window")) {
    return "WhatsApp no permite mensajes de texto libre fuera de la ventana de 24 horas. El contacto debe escribir primero o hay que enviar una plantilla aprobada.";
  }
  return msg;
}

export function extractKapsoErrorMessage(raw: unknown, httpStatus: number): string {
  if (typeof raw === "string" && raw.trim()) return translateKapsoMessage(raw.trim());

  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    if (typeof o.error === "string" && o.error.trim()) {
      return translateKapsoMessage(o.error.trim());
    }
    if (o.error && typeof o.error === "object") {
      const err = o.error as Record<string, unknown>;
      if (typeof err.message === "string" && err.message.trim()) {
        return translateKapsoMessage(err.message.trim());
      }
    }
    if (typeof o.message === "string" && o.message.trim()) {
      return translateKapsoMessage(o.message.trim());
    }
  }

  return `Error de Kapso (${httpStatus})`;
}
