import { z } from "zod";

export const autoMessageSettingsSchema = z.object({
  enabled: z.boolean().optional(),
  pauseOnHandoff: z.boolean().optional(),
  requireAgentOn: z.boolean().optional(),
});

export const autoMessageRuleBaseSchema = z.object({
  nombre: z.string().min(1).max(160),
  activo: z.boolean().optional(),
  orden: z.number().int().min(1).optional(),
  scope: z.enum(["global", "group"]),
  leadGroupId: z.number().int().positive().nullable().optional(),
  channelId: z.number().int().positive().nullable().optional(),
  delayMinutes: z.number().int().min(1).max(1440),
  contentMode: z.enum(["template", "ai"]),
  messageTemplate: z.string().max(4096).nullable().optional(),
  aiPromptAddon: z.string().max(2000).nullable().optional(),
  botId: z.number().int().positive().nullable().optional(),
});

export type AutoMessageRuleInput = z.infer<typeof autoMessageRuleBaseSchema>;

function autoMessageRuleRefine(data: AutoMessageRuleInput, ctx: z.RefinementCtx) {
  if (data.scope === "group" && !data.leadGroupId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "leadGroupId requerido para scope group",
      path: ["leadGroupId"],
    });
  }
  if (data.contentMode === "template" && !data.messageTemplate?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "messageTemplate requerido en modo template",
      path: ["messageTemplate"],
    });
  }
}

export const autoMessageRuleSchema =
  autoMessageRuleBaseSchema.superRefine(autoMessageRuleRefine);

/** PATCH: sin superRefine (Zod no permite .partial() con refinements) */
export const autoMessageRulePatchSchema = autoMessageRuleBaseSchema.partial();

export function mergeAutoMessageRule(
  existing: AutoMessageRuleInput,
  patch: z.infer<typeof autoMessageRulePatchSchema>
): AutoMessageRuleInput {
  return {
    nombre: patch.nombre ?? existing.nombre,
    activo: patch.activo ?? existing.activo,
    orden: patch.orden ?? existing.orden,
    scope: patch.scope ?? existing.scope,
    leadGroupId:
      patch.leadGroupId !== undefined ? patch.leadGroupId : existing.leadGroupId,
    channelId: patch.channelId !== undefined ? patch.channelId : existing.channelId,
    delayMinutes: patch.delayMinutes ?? existing.delayMinutes,
    contentMode: patch.contentMode ?? existing.contentMode,
    messageTemplate:
      patch.messageTemplate !== undefined
        ? patch.messageTemplate
        : existing.messageTemplate,
    aiPromptAddon:
      patch.aiPromptAddon !== undefined ? patch.aiPromptAddon : existing.aiPromptAddon,
    botId: patch.botId !== undefined ? patch.botId : existing.botId,
  };
}

export const leadGroupSchema = z.object({
  nombre: z.string().min(1).max(160),
  descripcion: z.string().max(2000).nullable().optional(),
  activo: z.boolean().optional(),
  defaultBotId: z.number().int().positive().nullable().optional(),
});

export const leadGroupMemberSchema = z.object({
  personaId: z.number().int().positive(),
});

export const assignBotSchema = z.object({
  botId: z.number().int().positive(),
});
