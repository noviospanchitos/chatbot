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

function formatProduct(p: CatalogProduct): string {
  const path = new URL(p.url).pathname;
  const inStock = p.variants.filter(hasStock);
  const outOfStock = p.variants.filter((v) => !hasStock(v));

  // El precio relevante es el de los talles con stock (los agotados pueden tener otro precio)
  const priced = inStock.length > 0 ? inStock : p.variants;
  const prices = [...new Set(priced.map((v) => v.price))];
  const first = priced[0];
  const priceText =
    prices.length === 1 && first
      ? `${first.price}${first.transferPrice ? ` (transferencia ${first.transferPrice})` : ""}`
      : "precio según variante";

  const variantText = (v: CatalogVariant) => {
    const units = v.stock === null ? "" : ` (${v.stock} u.)`;
    const price = prices.length > 1 ? ` ${v.price}` : "";
    return `${v.label || "único"}${units}${price}`;
  };

  if (inStock.length === 0) {
    return `- ${p.name} | ${priceText} | AGOTADO en todos los talles | ${path}`;
  }

  const parts = [`- ${p.name}`, priceText, `CON STOCK: ${inStock.map(variantText).join(", ")}`];
  if (outOfStock.length > 0) {
    parts.push(`SIN STOCK: ${outOfStock.map((v) => v.label || "único").join(", ")}`);
  }
  parts.push(path);
  return parts.join(" | ");
}

export function formatCatalogText(products: CatalogProduct[], storeUrl: string, syncedAt: Date): string {
  const sorted = [...products].sort((a, b) => {
    const sa = a.variants.some(hasStock) ? 0 : 1;
    const sb = b.variants.some(hasStock) ? 0 : 1;
    return sa - sb || a.name.localeCompare(b.name, "es");
  });

  const fecha = syncedAt.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });
  const header = `Tienda: ${normalizeStoreUrl(storeUrl).origin} — ${products.length} productos — actualizado ${fecha}`;
  return [header, ...sorted.map(formatProduct)].join("\n");
}
