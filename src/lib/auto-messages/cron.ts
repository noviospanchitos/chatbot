import cron, { type ScheduledTask } from "node-cron";
import { runAutoMessagesJob } from "./run-job";

const globalForCron = globalThis as unknown as {
  autoMessagesCronTask?: ScheduledTask;
  autoMessagesCronStarted?: boolean;
};

function envFlag(name: string): boolean {
  const v = process.env[name]?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

export function startAutoMessagesCron(): ScheduledTask | null {
  if (!envFlag("AUTO_MESSAGES_CRON_ENABLED")) {
    return null;
  }

  if (globalForCron.autoMessagesCronStarted) {
    return globalForCron.autoMessagesCronTask ?? null;
  }

  const tz = process.env.AUTO_MESSAGES_CRON_TZ?.trim() || "America/Argentina/Cordoba";
  const cronExpr = process.env.AUTO_MESSAGES_CRON_EXPR?.trim() || "*/1 * * * *";

  if (!cron.validate(cronExpr)) {
    console.error(
      `[auto-messages-cron] expresión inválida AUTO_MESSAGES_CRON_EXPR="${cronExpr}"`
    );
    return null;
  }

  const runAndLog = async () => {
    try {
      const result = await runAutoMessagesJob();
      console.log(
        `[auto-messages-cron] enabled=${result.enabled} scanned=${result.scanned} sent=${result.sent} skipped=${result.skipped} errors=${result.errors.length}`
      );
    } catch (error) {
      console.error("[auto-messages-cron] error:", error);
    }
  };

  const task = cron.schedule(
    cronExpr,
    () => {
      void runAndLog();
    },
    { timezone: tz }
  );

  globalForCron.autoMessagesCronStarted = true;
  globalForCron.autoMessagesCronTask = task;

  console.log(`[auto-messages-cron] programado "${cronExpr}" (${tz})`);

  return task;
}
