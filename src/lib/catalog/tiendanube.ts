/**
 * Lee el catálogo público de una tienda Tiendanube (sin API key):
 * sitemap.xml → páginas /productos/{handle}/ → atributo data-variants (precio y stock por talle).
 */

const USER_AGENT = "chat-generico-catalog-sync/1.0";
const CONCURRENCY = 3;
const TIMEOUT_MS = 20_000;

export type CatalogVariant = {
  label: string;
  price: string;
  transferPrice: string | null;
  /** null = stock ilimitado */
  stock: number | null;
  available: boolean;
};

export type CatalogProduct = {
  name: string;
  url: string;
  variants: CatalogVariant[];
};

type RawVariant = {
  option0?: string | null;
  option1?: string | null;
  option2?: string | null;
  price_short?: string | null;
  price_with_payment_discount_short?: string | null;
  stock?: number | null;
  available?: boolean;
  is_visible?: boolean;
};

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xml" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
  return res.text();
}

function normalizeStoreUrl(storeUrl: string): URL {
  const url = new URL(storeUrl.trim());
  url.pathname = "/";
  url.search = "";
  url.hash = "";
  return url;
}

export async function listProductUrls(storeUrl: string): Promise<string[]> {
  const base = normalizeStoreUrl(storeUrl);
  const xml = await fetchText(new URL("/sitemap.xml", base).toString());
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decodeHtmlEntities(m[1].trim()));
  const productUrls = locs.filter((u) => /\/productos\/[^/?#]+\/?$/.test(new URL(u).pathname));
  return [...new Set(productUrls)];
}

export function parseProductPage(html: string, url: string): CatalogProduct | null {
  const variantsMatch = html.match(/data-variants="([^"]*)"/);
  if (!variantsMatch) return null;

  let raw: RawVariant[];
  try {
    raw = JSON.parse(decodeHtmlEntities(variantsMatch[1]));
  } catch {
    return null;
  }

  const nameMatch =
    html.match(/<meta property="og:title" content="([^"]*)"/) ||
    html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  const name = nameMatch ? decodeHtmlEntities(nameMatch[1].replace(/<[^>]+>/g, "").trim()) : url;

  const variants = raw
    .filter((v) => v.is_visible !== false)
    .map((v) => ({
      label: [v.option0, v.option1, v.option2].filter(Boolean).join(" / "),
      price: v.price_short || "",
      transferPrice: v.price_with_payment_discount_short || null,
      stock: typeof v.stock === "number" ? v.stock : null,
      available: Boolean(v.available),
    }));

  return { name, url, variants };
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function fetchTiendanubeCatalog(
  storeUrl: string
): Promise<{ products: CatalogProduct[]; failed: string[] }> {
  const urls = await listProductUrls(storeUrl);
  const failed: string[] = [];

  const results = await mapWithConcurrency(urls, CONCURRENCY, async (url) => {
    try {
      const product = parseProductPage(await fetchText(url), url);
      if (!product) failed.push(url);
      return product;
    } catch {
      failed.push(url);
      return null;
    }
  });

  return { products: results.filter((p): p is CatalogProduct => p !== null), failed };
}

function hasStock(v: CatalogVariant): boolean {
  return v.available && (v.stock === null || v.stock > 0);
}

/** "$85.000,00" → "$85.000" (menos texto para el modelo) */
function shortPrice(price: string): string {
  return price.replace(/,00$/, "");
}

/**
 * Una línea compacta por producto con stock: solo los talles disponibles
 * (los que no figuran no tienen stock), para no pasar el límite de tokens del modelo.
 */
function formatProduct(p: CatalogProduct): string {
  // Solo el identificador del producto: el link completo es <tienda>/productos/<id>/
  const slug = new URL(p.url).pathname.replace(/^\/productos\//, "").replace(/\/$/, "");
  const inStock = p.variants.filter(hasStock);

  const prices = [...new Set(inStock.map((v) => v.price))];
  const first = inStock[0];
  const priceText =
    prices.length === 1 && first
      ? `${shortPrice(first.price)}${first.transferPrice ? ` (transf. ${shortPrice(first.transferPrice)})` : ""}`
      : "precio según talle";

  const variantText = (v: CatalogVariant) =>
    `${v.label || "único"}${prices.length > 1 ? ` ${shortPrice(v.price)}` : ""}`;

  return `- ${p.name} | ${priceText} | talles: ${inStock.map(variantText).join(", ")} | ${slug}`;
}

/** Solo productos con stock (los agotados no se listan), para no pasar el límite de tokens del modelo. */
export function formatCatalogText(products: CatalogProduct[], storeUrl: string, syncedAt: Date): string {
  const byName = (a: CatalogProduct, b: CatalogProduct) => a.name.localeCompare(b.name, "es");
  const available = products.filter((p) => p.variants.some(hasStock)).sort(byName);

  const fecha = syncedAt.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });
  const origin = normalizeStoreUrl(storeUrl).origin;
  return [
    `Tienda: ${origin} — actualizado ${fecha} — link de cada producto: ${origin}/productos/<id>/`,
    ...available.map(formatProduct),
  ].join("\n");
}
