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
  leadText?: string,
  /** Versión corta (catálogo solo con nombres) para cuando el pedido completo es muy largo */
  options: { compact?: boolean } = {}
): string {
  const base = `${bot.promptText}

${todayLine()}`;
  if (!bot.catalogText?.trim()) return base;

  const helper = leadText?.trim() ? buildSizeHelper(bot.catalogText, leadText) : null;

  // Si el cliente pidió un talle: va la lista exacta de ese talle y, del resto del catálogo,
  // solo los nombres. Así el pedido a la IA es mucho más corto y no pasa el límite de
  // 8.000 tokens por minuto del modelo gratuito (Groq), que si se pasa no responde nada.
  if (helper || options.compact) {
    return `${base}

${catalogHeader(bot.catalogText)}
${helper ?? "Para precio, talles y stock de un producto, pedile al cliente el modelo y el talle: el sistema te pasa los datos exactos en el próximo mensaje."}

OTROS PRODUCTOS CON STOCK (solo nombres; si preguntan por alguno, pedí el talle y decí que lo revisás):
${catalogNames(bot.catalogText)}`;
  }

  return `${base}

CATÁLOGO ACTUAL DE LA TIENDA (stock real por talle, sincronizado automáticamente)
Reglas de stock:
- Esta lista es la única fuente válida de productos, precios, talles y stock. Si hay diferencias con lo dicho antes, vale esta lista.
- Cada producto lista en "talles:" SOLO los talles con stock. Si el talle que piden no aparece ahí, no hay: decilo claramente y ofrecé los talles disponibles o un modelo parecido con stock.
- "transf." es el precio pagando por transferencia o efectivo.
- La lista tiene solo productos con stock. Si uno no está, no lo tenemos o se agotó: decilo y ofrecé algo parecido.
- Link de un producto: el dominio de la tienda + "/productos/" + el id del final de su línea + "/".

${bot.catalogText.trim()}`;
}

/** Primera línea del catálogo (tienda, fecha y cómo armar el link) + reglas mínimas. */
function catalogHeader(catalogText: string): string {
  const first = catalogText.trim().split("\n")[0];
  return `CATÁLOGO DE LA TIENDA (sincronizado automáticamente)
${first}
- "transf." es el precio pagando por transferencia o efectivo.
- Link de un producto: el dominio de la tienda + "/productos/" + el id del final de su línea + "/".`;
}

function catalogNames(catalogText: string): string {
  return catalogText
    .split("\n")
    .map((l) => l.match(/^- (.+?) \|/)?.[1])
    .filter(Boolean)
    .join(", ");
}
