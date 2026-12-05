import type { AgentStatus } from "@prisma/client";

/** agentStatus inicial al crear conversación según si el bot está activo en configuración */
export function agentStatusForBot(bot: { activo: boolean }): AgentStatus {
  return bot.activo ? "ON" : "OFF";
}
