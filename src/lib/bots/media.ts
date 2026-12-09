/**
 * Imágenes que un bot puede enviar por WhatsApp.
 * El modelo las pide escribiendo una marca en su respuesta, por ejemplo [[IMAGEN:guia_talles]];
 * el sistema saca la marca del texto y envía la imagen con su texto fijo.
 * El link queda acá (no lo escribe el modelo) para que no se pueda inventar ni romper.
 * WhatsApp solo acepta JPG o PNG (no WebP).
 */

export type BotImage = { key: string; url: string; caption: string };

const BOT_IMAGES: Record<string, Record<string, Omit<BotImage, "key">>> = {
  "bot-dree": {
    guia_talles: {
      url: "https://acdn-us.mitiendanube.com/stores/005/946/820/products/talle-a2a2ca6a7e193ab6b317962510475332-1024-1024.png",
      caption:
        "Medí en cm la plantilla de una zapatilla que te quede bien (no el pie) y compará con esta guía 👟",
    },
  },
};

const MARKER = /\[\[\s*IMAGEN\s*:\s*([a-z0-9_]+)\s*\]\]/gi;

/** Saca las marcas de imagen del texto y devuelve las imágenes conocidas para ese bot. */
export function extractBotImages(
  text: string,
  botSlug: string
): { text: string; images: BotImage[] } {
  const library = BOT_IMAGES[botSlug] ?? {};
  const keys = new Set<string>();
  for (const m of text.matchAll(MARKER)) keys.add(m[1].toLowerCase());

  const images = [...keys]
    .filter((key) => library[key])
    .map((key) => ({ key, ...library[key] }));

  const cleaned = text
    .replace(MARKER, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { text: cleaned, images };
}
