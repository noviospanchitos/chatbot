/**
 * Error común para cualquier proveedor de WhatsApp (Kapso o Zernio).
 * `outsideWindow` = WhatsApp rechazó un texto libre porque pasaron más de 24 h
 * desde el último mensaje del contacto.
 */
export class WhatsAppApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly outsideWindow = false
  ) {
    super(message);
    this.name = "WhatsAppApiError";
  }
}

export const OUTSIDE_WINDOW_MESSAGE =
  "WhatsApp no permite mensajes de texto libre fuera de la ventana de 24 horas. El contacto debe escribir primero o hay que enviar una plantilla aprobada.";
