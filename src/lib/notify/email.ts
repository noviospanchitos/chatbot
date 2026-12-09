import nodemailer from "nodemailer";

/**
 * Aviso por email al equipo (SMTP: Gmail con contraseña de aplicación, Brevo, etc.).
 * Variables: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, NOTIFY_EMAIL_TO (y opcional SMTP_FROM).
 * Si falta alguna, no envía y lo deja en el log: el pendiente igual queda marcado en el panel.
 */
export async function sendNotificationEmail(params: { subject: string; text: string }): Promise<boolean> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const to = process.env.NOTIFY_EMAIL_TO?.trim();
  const port = parseInt(process.env.SMTP_PORT?.trim() || "587", 10);

  if (!host || !user || !pass || !to) {
    console.log("[notify/email] SMTP o NOTIFY_EMAIL_TO sin configurar: no se envió el aviso");
    return false;
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
    await transporter.sendMail({
      from: process.env.SMTP_FROM?.trim() || user,
      to,
      subject: params.subject,
      text: params.text,
    });
    console.log("[notify/email] aviso enviado");
    return true;
  } catch (e) {
    console.error("[notify/email] no se pudo enviar el aviso:", e instanceof Error ? e.message : e);
    return false;
  }
}
