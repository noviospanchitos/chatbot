/**
 * Filtro de stock por talle, hecho por el código (no por la IA).
 *
 * Problema que resuelve: con un catálogo largo, la IA a veces "lee mal" y ofrece un
 * producto que no tiene el talle pedido. Si el cliente nombra un talle, acá armamos
 * la lista EXACTA de productos con stock en ese talle y se la damos ya resuelta.
 */

type CatalogLine = { name: string; sizes: string[]; line: string };

/** Talles de zapatillas y de jeans/bermudas que maneja la tienda. */
const MIN_SIZE = 33;
const MAX_SIZE = 47;
/** Máximo de productos que se listan por talle. */
const MAX_LISTED = 12;

/** Marcas/modelos para filtrar también por lo que pidió ("Vans en 40"). */
const BRANDS: Array<{ key: string; match: RegExp }> = [
  { key: "Vans", match: /\bvans?\b/i },
  { key: "Puma", match: /\bpumas?\b/i },
  { key: "Adidas", match: /\b(adidas|adi ?2000|adi200|samba|forum|superstar)\b/i },
  { key: "Nike", match: /\b(nike|jordan|af1|air force)\b/i },
  { key: "New Balance", match: /\b(new balance|nb|9060|530)\b/i },
  { key: "DC", match: /\bdc\b/i },
];

const BRAND_IN_NAME: Record<string, RegExp> = {
  Vans: /vans/i,
  Puma: /puma/i,
  Adidas: /adidas|adi ?2000|adi200|samba|forum|superstar/i,
  Nike: /nike|jordan/i,
  "New Balance": /new balance/i,
  DC: /\bdc\b/i,
};

/** Talles numéricos que nombra el cliente: "talle 40", "en 40", "40 y 41", "nro 39". */
export function extractRequestedSizes(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(/(?<![\d$.,])(\d{2})(?![\d.,])/g)) {
    const n = Number(m[1]);
    if (n >= MIN_SIZE && n <= MAX_SIZE) found.add(String(n));
  }
  return [...found];
}

export function extractRequestedBrands(text: string): string[] {
  return BRANDS.filter((b) => b.match.test(text)).map((b) => b.key);
}

/** Lee las líneas del catálogo: "- Nombre | precio | talles: 38, 39 | id". */
export function parseCatalogLines(catalogText: string): CatalogLine[] {
  const out: CatalogLine[] = [];
  for (const line of catalogText.split("\n")) {
    const m = line.match(/^- (.+?) \| .+? \| talles: (.+?) \| \S+$/);
    if (!m) continue;
    // "Gris / 40" → "40"; "40 $80.000" → "40"
    const sizes = m[2].split(",").map((s) => {
      const parts = s.trim().split("/").map((p) => p.trim());
      return parts[parts.length - 1].split(" ")[0];
    });
    out.push({ name: m[1], sizes, line });
  }
  return out;
}

/**
 * Devuelve el bloque de ayuda para el prompt, o null si el cliente no nombró un talle.
 */
export function buildSizeHelper(catalogText: string, leadText: string): string | null {
  const sizes = extractRequestedSizes(leadText);
  if (sizes.length === 0) return null;
  const brands = extractRequestedBrands(leadText);
  const products = parseCatalogLines(catalogText);

  const blocks = sizes.map((size) => {
    const matches = products.filter(
      (p) => p.sizes.includes(size) && (brands.length === 0 || brands.some((b) => BRAND_IN_NAME[b].test(p.name)))
    );
    const what = brands.length ? `${brands.join(" o ")} en talle ${size}` : `talle ${size}`;
    if (matches.length === 0) {
      return `${what}: NO HAY ningún producto con stock. Decilo claramente y ofrecé otros talles o modelos parecidos del catálogo.`;
    }
    // Tope para no pasar el límite de texto del modelo gratuito (Groq)
    const shown = matches.slice(0, MAX_LISTED);
    const more = matches.length - shown.length;
    const extra = more > 0 ? `\n(y ${more} más con ese talle: si busca algo puntual, preguntá modelo o estilo)` : "";
    return `${what} (${matches.length} con stock):\n${shown.map((p) => p.line).join("\n")}${extra}`;
  });

  return `STOCK YA REVISADO PARA ESTE MENSAJE (calculado por el sistema a partir del catálogo; es exacto)
Para el talle que pidió el cliente, ofrecé SOLO productos de esta lista. Cualquier producto que no esté acá NO tiene ese talle: no lo nombres para ese talle.
${blocks.join("\n\n")}`;
}
