import { prisma } from "@/lib/prisma";
import type { TagEntityType, TagSource } from "@prisma/client";

export async function applyTagKeys(params: {
  entityType: TagEntityType;
  entityId: number;
  tagKeys: string[];
  source?: TagSource;
  assignedByUserId?: number;
}) {
  const source = params.source || "manual";

  for (const fullKey of params.tagKeys) {
    const tag = await prisma.tag.findFirst({
      where: { key: fullKey, activo: true },
      include: { category: true },
    });
    if (!tag) continue;

    const cat = tag.category;
    if (cat.scope === "conversation" && params.entityType !== "conversation") continue;
    if (cat.scope === "persona" && params.entityType !== "persona") continue;

    if (cat.cardinality === "single") {
      const siblingIds = (
        await prisma.tag.findMany({
          where: { categoryId: cat.id },
          select: { id: true },
        })
      ).map((t) => t.id);

      await prisma.tagAssignment.deleteMany({
        where: {
          entityType: params.entityType,
          entityId: params.entityId,
          tagId: { in: siblingIds },
        },
      });
    }

    await prisma.tagAssignment.upsert({
      where: {
        entityType_entityId_tagId: {
          entityType: params.entityType,
          entityId: params.entityId,
          tagId: tag.id,
        },
      },
      create: {
        tagId: tag.id,
        entityType: params.entityType,
        entityId: params.entityId,
        source,
        assignedByUserId: params.assignedByUserId ?? null,
      },
      update: { source, assignedByUserId: params.assignedByUserId ?? null },
    });
  }
}
