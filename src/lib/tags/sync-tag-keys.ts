import { prisma } from "@/lib/prisma";
import type { TagEntityType, TagSource } from "@prisma/client";
import { applyTagKeys } from "./apply-tag-keys";

/** Reemplaza las etiquetas del entity por el conjunto indicado (solo keys válidas para su scope). */
export async function syncTagKeys(params: {
  entityType: TagEntityType;
  entityId: number;
  tagKeys: string[];
  source?: TagSource;
  assignedByUserId?: number;
}) {
  const scopes =
    params.entityType === "conversation"
      ? (["conversation", "both"] as const)
      : (["persona", "both"] as const);

  const applicableTags = await prisma.tag.findMany({
    where: {
      activo: true,
      category: { activo: true, scope: { in: [...scopes] } },
    },
    select: { id: true, key: true },
  });

  const wantedKeys = new Set(params.tagKeys);
  const wantedIds = new Set(
    applicableTags.filter((t) => wantedKeys.has(t.key)).map((t) => t.id)
  );
  const toRemove = applicableTags.filter((t) => !wantedIds.has(t.id)).map((t) => t.id);

  if (toRemove.length) {
    await prisma.tagAssignment.deleteMany({
      where: {
        entityType: params.entityType,
        entityId: params.entityId,
        tagId: { in: toRemove },
      },
    });
  }

  if (wantedIds.size) {
    await applyTagKeys({
      entityType: params.entityType,
      entityId: params.entityId,
      tagKeys: params.tagKeys,
      source: params.source,
      assignedByUserId: params.assignedByUserId,
    });
  }
}
