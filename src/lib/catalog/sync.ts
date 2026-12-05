import { prisma } from "@/lib/prisma";
import { fetchTiendanubeCatalog, formatCatalogText } from "./tiendanube";

export type CatalogSyncResult = {
  botId: number;
  ok: boolean;
  products?: number;
  failed?: number;
  error?: string;
};

/** Descarga el catálogo de la tienda del bot y lo guarda. Si falla, conserva el último catálogo bueno. */
export async function syncBotCatalog(botId: number): Promise<CatalogSyncResult> {
  const bot = await prisma.bot.findUnique({ where: { id: botId } });
  if (!bot?.catalogUrl) {
    return { botId, ok: false, error: "El bot no tiene URL de tienda configurada" };
  }

  try {
    const { products, failed } = await fetchTiendanubeCatalog(bot.catalogUrl);
    if (products.length === 0) {
      return { botId, ok: false, failed: failed.length, error: "No se encontraron productos en la tienda" };
    }

    const now = new Date();
    await prisma.bot.update({
      where: { id: botId },
      data: {
        catalogText: formatCatalogText(products, bot.catalogUrl, now),
        catalogSyncedAt: now,
      },
    });
    return { botId, ok: true, products: products.length, failed: failed.length };
  } catch (e) {
    return { botId, ok: false, error: e instanceof Error ? e.message : "Error de sincronización" };
  }
}

export async function syncAllBotCatalogs(): Promise<CatalogSyncResult[]> {
  const bots = await prisma.bot.findMany({
    where: { activo: true, catalogUrl: { not: null } },
    select: { id: true },
  });
  const results: CatalogSyncResult[] = [];
  for (const b of bots) {
    results.push(await syncBotCatalog(b.id));
  }
  return results;
}
