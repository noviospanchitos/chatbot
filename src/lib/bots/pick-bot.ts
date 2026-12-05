import { prisma } from "@/lib/prisma";

export async function pickBotForChannel(channelId: number): Promise<number> {
  const rows = await prisma.channelBot.findMany({
    where: { channelId, activo: true, bot: { activo: true } },
    include: { bot: true },
  });

  if (rows.length === 0) {
    throw new Error(`No hay bots activos para el canal ${channelId}`);
  }
  if (rows.length === 1) return rows[0]!.botId;

  const total = rows.reduce((s, r) => s + r.weight, 0);
  let r = Math.random() * total;
  for (const row of rows) {
    r -= row.weight;
    if (r <= 0) return row.botId;
  }
  return rows[rows.length - 1]!.botId;
}
