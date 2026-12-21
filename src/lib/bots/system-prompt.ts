import type { Bot } from "@prisma/client";
import { buildSizeHelper } from "@/lib/catalog/size-filter";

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
  bot: Pick<Bot, "promptText" | "catalogText">,
  /** Últimos mensajes del cliente: si nombra un talle, el sistema le arma la lista exacta */
  leadText?: string
): string {
  const base = `${bot.promptText}

${todayLine()}`;
  if (!bot.catalogText?.trim()) return base;

  return `${base}

CATÁLOGO ACTUAL DE LA TIENDA (stock real por talle, sincronizado automáticamente)
Reglas de stock:
- Esta lista es la única fuente válida de productos, precios, talles y stock. Si hay diferencias con lo dicho antes, vale esta lista.
- Cada producto lista en "talles:" SOLO los talles con stock. Si el talle que piden no aparece ahí, no hay: decilo claramente y ofrecé los talles disponibles o un modelo parecido con stock.
- "transf." es el precio pagando por transferencia o efectivo.
- La lista tiene solo productos con stock. Si uno no está, no lo tenemos o se agotó: decilo y ofrecé algo parecido.
- Link de un producto: el dominio de la tienda + "/productos/" + el id del final de su línea + "/".

${bot.catalogText.trim()}${sizeHelperBlock(bot.catalogText, leadText)}`;
}

function sizeHelperBlock(catalogText: string, leadText?: string): string {
  if (!leadText?.trim()) return "";
  const helper = buildSizeHelper(catalogText, leadText);
  return helper ? `\n\n${helper}` : "";
}
