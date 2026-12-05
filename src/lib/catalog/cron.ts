import cron, { type ScheduledTask } from "node-cron";
import { syncAllBotCatalogs } from "./sync";

const globalForCron = globalThis as unknown as {
  catalogSyncCronTask?: ScheduledTask;
  catalogSyncCronStarted?: boolean;
  catalogSyncRunning?: boolean;
};

function envFlag(name: string): boolean {
  const v = process.env[name]?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

async function runAndLog() {
  if (globalForCron.catalogSyncRunning) return;
  globalForCron.catalogSyncRunning = true;
  try {
    const results = await syncAllBotCatalogs();
    for (const r of results) {
      console.log(
        r.ok
          ? `[catalog-sync] bot=${r.botId} productos=${r.products} fallidos=${r.failed}`
          : `[catalog-sync] bot=${r.botId} error: ${r.error}`
      );
    }
  } catch (error) {
    console.error("[catalog-sync] error:", error);
  } finally {
    globalForCron.catalogSyncRunning = false;
  }
}

export function startCatalogSyncCron(): ScheduledTask | null {
  if (!envFlag("CATALOG_SYNC_ENABLED")) {
    return null;
  }

  if (globalForCron.catalogSyncCronStarted) {
    return globalForCron.catalogSyncCronTask ?? null;
  }

  const tz = process.env.AUTO_MESSAGES_CRON_TZ?.trim() || "America/Argentina/Cordoba";
  const cronExpr = process.env.CATALOG_SYNC_CRON_EXPR?.trim() || "*/30 * * * *";

  if (!cron.validate(cronExpr)) {
    console.error(`[catalog-sync] expresión inválida CATALOG_SYNC_CRON_EXPR="${cronExpr}"`);
    return null;
  }

  const task = cron.schedule(
    cronExpr,
    () => {
      void runAndLog();
    },
    { timezone: tz }
  );

  globalForCron.catalogSyncCronStarted = true;
  globalForCron.catalogSyncCronTask = task;

  console.log(`[catalog-sync] programado "${cronExpr}" (${tz})`);
  void runAndLog();

  return task;
}
