import type { Bot } from "@prisma/client";

/** Prompt de sistema del bot + catálogo sincronizado de la tienda (si tiene). */
export function buildBotSystemPrompt(
  bot: Pick<Bot, "promptText" | "catalogText">
): string {
  if (!bot.catalogText?.trim()) return bot.promptText;

  return `${bot.promptText}

CATÁLOGO ACTUAL DE LA TIENDA (stock real por talle, sincronizado automáticamente)
Reglas de stock:
- Esta lista es la única fuente válida de productos, precios, talles y stock. Si hay diferencias con lo dicho antes, vale esta lista.
- Solo ofrecé talles que figuran en "CON STOCK". Si el talle que piden está en "SIN STOCK" o no aparece, decí claramente que no hay y ofrecé los talles disponibles o un modelo parecido con stock.
- Si un producto dice "AGOTADO", no lo ofrezcas como disponible.
- Si un producto no está en la lista, no lo tenemos.
- Para mandar el link de un producto, usá el dominio de la tienda + la ruta que figura al final de la línea.

${bot.catalogText.trim()}`;
}
