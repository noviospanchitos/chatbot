import type { Bot } from "@prisma/client";

/** Fecha de hoy en Argentina, para promos con vencimiento ("hasta el 12/12"). */
function todayLine(now = new Date()): string {
  const fecha = now.toLocaleDateString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    weekday: "long",
    day: "numeric",
    month: "numeric",
    year: "numeric",
  });
  return `FECHA DE HOY: ${fecha}`;
}

/** Prompt de sistema del bot + fecha de hoy + catálogo sincronizado de la tienda (si tiene). */
export function buildBotSystemPrompt(
  bot: Pick<Bot, "promptText" | "catalogText">
): string {
  const base = `${bot.promptText}

${todayLine()}`;
  if (!bot.catalogText?.trim()) return base;

  return `${base}

CATÁLOGO ACTUAL DE LA TIENDA (stock real por talle, sincronizado automáticamente)
Reglas de stock:
- Esta lista es la única fuente válida de productos, precios, talles y stock. Si hay diferencias con lo dicho antes, vale esta lista.
- Cada producto lista en "talles:" SOLO los talles con stock. Si el talle que piden no aparece ahí, no hay: decilo claramente y ofrecé los talles disponibles o un modelo parecido con stock.
- Los productos de la línea "AGOTADOS" no tienen stock: no los ofrezcas como disponibles.
- "transf." es el precio pagando por transferencia o efectivo.
- Si un producto no está en la lista, no lo tenemos.
- Para mandar el link de un producto, usá el dominio de la tienda + la ruta que figura al final de la línea.

${bot.catalogText.trim()}`;
}
