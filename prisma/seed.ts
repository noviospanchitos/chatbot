import { PrismaClient, TagCardinality, TagScope } from "@prisma/client";
import bcrypt from "bcryptjs";
import { defaultTaggingPromptFromBotPrompt } from "../src/lib/tags/default-tagging-prompt";

const prisma = new PrismaClient();

const ROLE_DEFS = [
  {
    key: "admin",
    nombre: "Administrador",
    permissions: ["*"],
  },
  {
    key: "supervisor",
    nombre: "Supervisor",
    permissions: [
      "conversations:read_all",
      "conversations:assign",
      "conversations:reply",
      "conversations:close",
      "messages:read",
      "messages:send",
      "tags:read",
      "tags:write",
      "tags:auto",
      "bots:read",
      "bots:write",
      "channels:read",
      "channels:write",
      "users:read",
      "personas:read",
      "personas:write",
      "followups:read",
      "followups:write",
      "lead_groups:read",
      "lead_groups:write",
    ],
  },
  {
    key: "agent",
    nombre: "Agente",
    permissions: [
      "conversations:read_assigned",
      "conversations:assign_self",
      "conversations:reply",
      "messages:read",
      "messages:send",
      "tags:read",
      "tags:write",
      "tags:auto",
      "personas:read",
      "lead_groups:read",
    ],
  },
  {
    key: "viewer",
    nombre: "Solo lectura",
    permissions: [
      "conversations:read_all",
      "messages:read",
      "tags:read",
      "personas:read",
      "followups:read",
      "lead_groups:read",
    ],
  },
];

const TAG_CATEGORIES: Array<{
  key: string;
  nombre: string;
  descripcion: string;
  scope: TagScope;
  cardinality: TagCardinality;
}> = [
  { key: "fase_actual", nombre: "Fase actual", descripcion: "Etapa del flujo comercial", scope: "conversation", cardinality: "single" },
  { key: "perfil_psicologico", nombre: "Perfil psicológico", descripcion: "Perfil detectado", scope: "conversation", cardinality: "single" },
  { key: "temperatura", nombre: "Temperatura", descripcion: "Intención de compra", scope: "conversation", cardinality: "single" },
  { key: "segmento", nombre: "Segmento", descripcion: "Segmento del contacto", scope: "persona", cardinality: "single" },
];

const TAGS = [
  { key: "fase_actual:FASE_1", nombre: "Fase 1", categoria: "fase_actual", descripcion: "Apertura" },
  { key: "fase_actual:FASE_2", nombre: "Fase 2", categoria: "fase_actual", descripcion: "Descubrimiento" },
  { key: "perfil_psicologico:A_urgente", nombre: "A urgente", categoria: "perfil_psicologico", descripcion: "" },
  { key: "perfil_psicologico:B_analitica", nombre: "B analítica", categoria: "perfil_psicologico", descripcion: "" },
  { key: "temperatura:alta", nombre: "Alta", categoria: "temperatura", descripcion: "" },
  { key: "temperatura:media", nombre: "Media", categoria: "temperatura", descripcion: "" },
  { key: "temperatura:baja", nombre: "Baja", categoria: "temperatura", descripcion: "" },
  { key: "segmento:lead", nombre: "Lead", categoria: "segmento", descripcion: "" },
  { key: "segmento:comprador", nombre: "Comprador", categoria: "segmento", descripcion: "" },
];

const DEMO_PROMPT = `Eres un asistente de ventas por WhatsApp que habla de muebles. Sé cálido y profesional.
Responde en español, mensajes cortos. No digas que eres un bot.`;

const DEMO_TAGGING_PROMPT = defaultTaggingPromptFromBotPrompt(DEMO_PROMPT);
const DEMO_TAGGING_PROMPT_B = defaultTaggingPromptFromBotPrompt(
  DEMO_PROMPT + "\nUsá mensajes más breves."
);

async function main() {
  for (const r of ROLE_DEFS) {
    await prisma.role.upsert({
      where: { key: r.key },
      create: {
        key: r.key,
        nombre: r.nombre,
        permissions: r.permissions,
        estado: "ACTIVO",
      },
      update: {
        nombre: r.nombre,
        permissions: r.permissions,
        estado: "ACTIVO",
      },
    });
  }

  const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "admin" } });
  const email = process.env.SEED_ADMIN_EMAIL || "admin@local.dev";
  const password = process.env.SEED_ADMIN_PASSWORD || "admin123";
  const passwordHash = await bcrypt.hash(password, 10);

  const admin = await prisma.user.upsert({
    where: { email },
    create: {
      nombre: "Administrador",
      email,
      passwordHash,
      estado: "ACTIVO",
    },
    update: { nombre: "Administrador", passwordHash, estado: "ACTIVO" },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: adminRole.id } },
    create: { userId: admin.id, roleId: adminRole.id },
    update: {},
  });

  const phoneId = process.env.KAPSO_PHONE_NUMBER_ID || "demo_phone_number_id";
  const channel = await prisma.channel.upsert({
    where: { slug: "principal" },
    create: {
      slug: "principal",
      nombre: "Línea principal",
      kapsoPhoneNumberId: phoneId,
      activo: true,
    },
    update: { kapsoPhoneNumberId: phoneId, activo: true },
  });

  const botA = await prisma.bot.upsert({
    where: { slug: "control" },
    create: {
      slug: "control",
      nombre: "Bot control",
      promptText: DEMO_PROMPT,
      taggingPromptText: DEMO_TAGGING_PROMPT,
      model: "gpt-4.1-mini",
      version: "1.0",
      activo: true,
    },
    update: {
      activo: true,
      promptText: DEMO_PROMPT,
      taggingPromptText: DEMO_TAGGING_PROMPT,
    },
  });

  const botBPrompt = DEMO_PROMPT + "\nUsá mensajes más breves.";
  const botB = await prisma.bot.upsert({
    where: { slug: "variant-b" },
    create: {
      slug: "variant-b",
      nombre: "Bot variante B",
      promptText: botBPrompt,
      taggingPromptText: DEMO_TAGGING_PROMPT_B,
      model: "gpt-4.1-mini",
      version: "1.0-b",
      activo: true,
    },
    update: {
      activo: true,
      promptText: botBPrompt,
      taggingPromptText: DEMO_TAGGING_PROMPT_B,
    },
  });

  const botsWithoutTagging = await prisma.bot.findMany({
    where: { taggingPromptText: null },
  });
  for (const bot of botsWithoutTagging) {
    await prisma.bot.update({
      where: { id: bot.id },
      data: { taggingPromptText: defaultTaggingPromptFromBotPrompt(bot.promptText) },
    });
  }

  await prisma.channelBot.upsert({
    where: { channelId_botId: { channelId: channel.id, botId: botA.id } },
    create: { channelId: channel.id, botId: botA.id, weight: 50, experimentSlug: "demo-ab", activo: true },
    update: { weight: 50, activo: true },
  });

  await prisma.channelBot.upsert({
    where: { channelId_botId: { channelId: channel.id, botId: botB.id } },
    create: { channelId: channel.id, botId: botB.id, weight: 50, experimentSlug: "demo-ab", activo: true },
    update: { weight: 50, activo: true },
  });

  const categoryMap: Record<string, number> = {};
  for (const c of TAG_CATEGORIES) {
    const row = await prisma.tagCategory.upsert({
      where: { key: c.key },
      create: c,
      update: c,
    });
    categoryMap[c.key] = row.id;
  }

  for (const t of TAGS) {
    const categoryId = categoryMap[t.categoria];
    if (!categoryId) continue;
    await prisma.tag.upsert({
      where: { key: t.key },
      create: {
        categoryId,
        key: t.key,
        nombre: t.nombre,
        descripcion: t.descripcion || null,
        activo: true,
      },
      update: {
        categoryId,
        nombre: t.nombre,
        descripcion: t.descripcion || null,
        activo: true,
      },
    });
  }

  await prisma.autoMessageSettings.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      enabled: true,
      pauseOnHandoff: true,
      requireAgentOn: false,
    },
    update: { enabled: true, requireAgentOn: false },
  });

  console.log("Seed OK. Admin:", email, "/", password);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
