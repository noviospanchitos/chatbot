import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { startAutoMessagesCron } from "../src/lib/auto-messages/cron";
import { startCatalogSyncCron } from "../src/lib/catalog/cron";

// Cargar .env en este proceso (los crons leen process.env al iniciarse); no pisa variables ya definidas
if (existsSync(".env") && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(".env");
}

const isDev = process.argv.includes("--dev");

function cronEnabled(): boolean {
  const v = process.env.AUTO_MESSAGES_CRON_ENABLED?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

if (cronEnabled()) {
  startAutoMessagesCron();
} else {
  console.log(
    "[auto-messages-cron] desactivado — definí AUTO_MESSAGES_CRON_ENABLED=true para activarlo"
  );
}

if (!startCatalogSyncCron()) {
  console.log("[catalog-sync] desactivado — definí CATALOG_SYNC_ENABLED=true para activarlo");
}

const child = spawn(isDev ? "next dev" : "next start", {
  stdio: "inherit",
  env: process.env,
  shell: true,
});

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
