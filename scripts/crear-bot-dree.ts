/**
 * Crea el "Bot DREE" (demo para la tienda DREE en Tiendanube), lo deja como único bot
 * de la línea principal y sincroniza su catálogo.
 * Uso (después de `npx prisma db seed`): npx tsx scripts/crear-bot-dree.ts
 * Si el bot ya existe no pisa su prompt (puede haberse editado desde el panel),
 * salvo con --actualizar-prompt: npx tsx scripts/crear-bot-dree.ts --actualizar-prompt
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "../src/lib/prisma";
import { syncBotCatalog } from "../src/lib/catalog/sync";
import { defaultTaggingPromptFromBotPrompt } from "../src/lib/tags/default-tagging-prompt";

const SLUG = "bot-dree";
const STORE_URL = "https://dreeworld.mitiendanube.com/";

async function main() {
  const promptText = readFileSync(join(__dirname, "..", "prisma", "bots", "dree-prompt.txt"), "utf8");
  const model = process.env.OPENAI_BOT_MODEL?.trim() || "openai/gpt-oss-120b";

  const updatePrompt = process.argv.includes("--actualizar-prompt");
  const found = await prisma.bot.findUnique({ where: { slug: SLUG } });
  const existing =
    found && updatePrompt
      ? await prisma.bot.update({ where: { id: found.id }, data: { promptText } })
      : found;
  const bot =
    existing ??
    (await prisma.bot.create({
      data: {
        slug: SLUG,
        nombre: "Bot DREE",
        promptText,
        taggingPromptText: defaultTaggingPromptFromBotPrompt(promptText),
        model,
        catalogUrl: STORE_URL,
        activo: true,
      },
    }));
  console.log(
    !found
      ? `Bot DREE creado (id ${bot.id})`
      : updatePrompt
        ? `Bot DREE (id ${bot.id}): prompt actualizado desde prisma/bots/dree-prompt.txt`
        : `Bot DREE ya existía (id ${bot.id}), no se modificó el prompt (usá --actualizar-prompt para reemplazarlo)`
  );
  console.log(
    `Instrucción para enviar la guía de talles: ${bot.promptText.includes("[[IMAGEN:guia_talles]]") ? "sí" : "NO (prompt viejo)"}`
  );

  const channel = await prisma.channel.findUnique({ where: { slug: "principal" } });
  if (channel) {
    await prisma.channelBot.updateMany({
      where: { channelId: channel.id, botId: { not: bot.id } },
      data: { activo: false },
    });
    await prisma.channelBot.upsert({
      where: { channelId_botId: { channelId: channel.id, botId: bot.id } },
      create: { channelId: channel.id, botId: bot.id, weight: 100, activo: true },
      update: { weight: 100, activo: true },
    });
    console.log(`Línea principal atendida solo por Bot DREE`);
  } else {
    console.log("No existe el canal 'principal': corré primero `npx prisma db seed`");
  }

  const sync = await syncBotCatalog(bot.id);
  console.log(
    sync.ok
      ? `Catálogo sincronizado: ${sync.products} productos (${sync.failed} fallidos)`
      : `No se pudo sincronizar el catálogo: ${sync.error}`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
