export type CatalogTag = {
  key: string;
  nombre: string;
  descripcion?: string | null;
};

export type CatalogCategory = {
  key: string;
  nombre: string;
  descripcion?: string | null;
  scope: string;
  cardinality: string;
  tags: CatalogTag[];
};

export type TagAssignmentDisplay = {
  tag: {
    key: string;
    nombre: string;
    descripcion?: string | null;
    category?: {
      key: string;
      nombre: string;
      descripcion?: string | null;
      scope: string;
      cardinality: string;
    } | null;
  };
};

export type EnrichedTagDetail = {
  tagKey: string;
  tagNombre: string;
  tagDescripcion: string | null;
  categoryKey: string;
  categoryNombre: string;
  categoryDescripcion: string | null;
  scope: string;
};

function trimOrNull(s: string | null | undefined): string | null {
  const t = s?.trim();
  return t ? t : null;
}

export function buildCatalogLookup(categories: CatalogCategory[]) {
  const byKey = new Map<string, { tag: CatalogTag; category: CatalogCategory }>();
  for (const cat of categories) {
    for (const t of cat.tags) {
      byKey.set(t.key, { tag: t, category: cat });
    }
  }
  return byKey;
}

export function enrichAssignments(
  assignments: TagAssignmentDisplay[],
  lookup: ReturnType<typeof buildCatalogLookup>
): EnrichedTagDetail[] {
  return assignments
    .filter((a) => a.tag?.key)
    .map((a) => {
      const hit = lookup.get(a.tag.key);
      const cat = a.tag.category ?? hit?.category;
      return {
        tagKey: a.tag.key,
        tagNombre: a.tag.nombre,
        tagDescripcion:
          trimOrNull(a.tag.descripcion) ?? trimOrNull(hit?.tag.descripcion) ?? null,
        categoryKey: cat?.key ?? hit?.category.key ?? "",
        categoryNombre: cat?.nombre ?? hit?.category.nombre ?? "—",
        categoryDescripcion:
          trimOrNull(cat?.descripcion) ?? trimOrNull(hit?.category.descripcion) ?? null,
        scope: cat?.scope ?? hit?.category.scope ?? "conversation",
      };
    });
}

export function assignmentsFromKeys(
  keys: string[],
  categories: CatalogCategory[]
): TagAssignmentDisplay[] {
  const byKey = new Map<string, { tag: CatalogTag; category: CatalogCategory }>();
  for (const cat of categories) {
    for (const t of cat.tags) {
      byKey.set(t.key, { tag: t, category: cat });
    }
  }
  const out: TagAssignmentDisplay[] = [];
  for (const key of keys) {
    const hit = byKey.get(key);
    if (!hit) continue;
    out.push({
      tag: {
        key: hit.tag.key,
        nombre: hit.tag.nombre,
        descripcion: hit.tag.descripcion,
        category: {
          key: hit.category.key,
          nombre: hit.category.nombre,
          descripcion: hit.category.descripcion,
          scope: hit.category.scope,
          cardinality: hit.category.cardinality,
        },
      },
    });
  }
  return out;
}

export function tagLabel(a: TagAssignmentDisplay): string {
  const cat = a.tag.category?.nombre;
  return cat ? `${cat}: ${a.tag.nombre}` : a.tag.nombre;
}

export function toggleTagKey(
  keys: string[],
  category: CatalogCategory,
  tagKey: string
): string[] {
  if (category.cardinality === "single") {
    const prefix = `${category.key}:`;
    const withoutCat = keys.filter((k) => !k.startsWith(prefix));
    const already = keys.includes(tagKey);
    return already ? withoutCat : [...withoutCat, tagKey];
  }
  return keys.includes(tagKey) ? keys.filter((k) => k !== tagKey) : [...keys, tagKey];
}
