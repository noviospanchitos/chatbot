"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { readApiError } from "@/lib/api-client";
import { Modal } from "@/components/ui/Modal";
import { FormActions } from "@/components/ui/FormField";
import { cn } from "@/lib/utils";
import { TagLeadDetailModal } from "@/components/conversations/TagLeadDetailModal";
import {
  assignmentsFromKeys,
  buildCatalogLookup,
  enrichAssignments,
  tagLabel,
  toggleTagKey,
  type CatalogCategory,
  type TagAssignmentDisplay,
} from "@/lib/tags/tag-catalog-ui";

type Assignment = TagAssignmentDisplay;

function keysFromAssignments(rows: Assignment[] | undefined) {
  return (rows || []).filter((r) => r.tag?.key).map((r) => r.tag.key);
}

type LiveProps = {
  mode?: "live";
  conversationId: string;
  personaId?: number;
  previewConvKeys?: never;
  previewPersonaKeys?: never;
  onPreviewTagsChange?: never;
};

type PreviewProps = {
  mode: "preview";
  conversationId?: never;
  personaId?: never;
  previewConvKeys: string[];
  previewPersonaKeys: string[];
  onPreviewTagsChange: (conv: string[], persona: string[]) => void;
};

export function ConversationTagEditor({
  mode = "live",
  conversationId,
  personaId,
  previewConvKeys = [],
  previewPersonaKeys = [],
  onPreviewTagsChange,
  onError,
}: (LiveProps | PreviewProps) & { onError?: (msg: string) => void }) {
  const isPreview = mode === "preview";
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [convKeys, setConvKeys] = useState<string[]>([]);
  const [personaKeys, setPersonaKeys] = useState<string[]>([]);

  const { data: catalog } = useQuery({
    queryKey: ["tags-catalog"],
    queryFn: async () => {
      const res = await fetch("/api/tags/catalog");
      if (!res.ok) throw new Error("Error al cargar catálogo");
      return res.json() as Promise<{ categories: CatalogCategory[] }>;
    },
  });

  const { data: convTags } = useQuery({
    queryKey: ["conversation-tags", conversationId],
    enabled: !isPreview && !!conversationId,
    queryFn: async () => {
      const res = await fetch(`/api/conversations/${conversationId}/tags`);
      if (!res.ok) throw new Error("Error");
      return res.json() as Promise<{ tags: Assignment[] }>;
    },
  });

  const { data: personaTags } = useQuery({
    queryKey: ["persona-tags", personaId],
    enabled: !isPreview && !!personaId,
    queryFn: async () => {
      const res = await fetch(`/api/personas/${personaId}/tags`);
      if (!res.ok) throw new Error("Error");
      return res.json() as Promise<{ tags: Assignment[] }>;
    },
  });

  useEffect(() => {
    if (!open) return;
    if (isPreview) {
      setConvKeys(previewConvKeys);
      setPersonaKeys(previewPersonaKeys);
    } else {
      setConvKeys(keysFromAssignments(convTags?.tags));
      setPersonaKeys(keysFromAssignments(personaTags?.tags));
    }
  }, [open, isPreview, previewConvKeys, previewPersonaKeys, convTags?.tags, personaTags?.tags]);

  const convCategories = useMemo(
    () =>
      (catalog?.categories || []).filter(
        (c) => c.scope === "conversation" || c.scope === "both"
      ),
    [catalog]
  );

  const personaCategories = useMemo(
    () =>
      (catalog?.categories || []).filter((c) => c.scope === "persona" || c.scope === "both"),
    [catalog]
  );

  const saveMut = useMutation({
    mutationFn: async () => {
      if (isPreview) {
        onPreviewTagsChange?.(convKeys, personaKeys);
        return;
      }

      const convRes = await fetch(`/api/conversations/${conversationId}/tags`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tag_keys: convKeys }),
      });
      if (!convRes.ok) throw new Error(await readApiError(convRes, "No se guardaron etiquetas"));

      if (personaId) {
        const pRes = await fetch(`/api/personas/${personaId}/tags`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tag_keys: personaKeys }),
        });
        if (!pRes.ok) throw new Error(await readApiError(pRes, "No se guardaron etiquetas de persona"));
      }
    },
    onSuccess: () => {
      if (!isPreview) {
        qc.invalidateQueries({ queryKey: ["conversation", conversationId] });
        qc.invalidateQueries({ queryKey: ["conversation-tags", conversationId] });
        if (personaId) qc.invalidateQueries({ queryKey: ["persona-tags", personaId] });
      }
      setOpen(false);
    },
    onError: (e) => {
      onError?.(e instanceof Error ? e.message : "Error al guardar etiquetas");
    },
  });

  const convAssignments = isPreview
    ? assignmentsFromKeys(previewConvKeys, convCategories)
    : (convTags?.tags || []).filter((a) => a.tag?.key);

  const personaAssignments = isPreview
    ? assignmentsFromKeys(previewPersonaKeys, personaCategories)
    : (personaTags?.tags || []).filter((a) => a.tag?.key);

  const allAssignments = [...convAssignments, ...personaAssignments];

  const catalogLookup = useMemo(
    () => buildCatalogLookup(catalog?.categories || []),
    [catalog?.categories]
  );

  const detailConvItems = useMemo(
    () => enrichAssignments(convAssignments, catalogLookup),
    [convAssignments, catalogLookup]
  );

  const detailPersonaItems = useMemo(
    () => enrichAssignments(personaAssignments, catalogLookup),
    [personaAssignments, catalogLookup]
  );

  return (
    <>
      <div className="mt-3 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {allAssignments.length === 0 ? (
            <span className="text-xs text-slate-500">Sin etiquetas</span>
          ) : (
            allAssignments.map((a, i) => (
              <span
                key={`${a.tag.key}-${i}`}
                className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900 ring-1 ring-amber-200"
                title={a.tag.key}
              >
                {tagLabel(a)}
              </span>
            ))
          )}
          {allAssignments.length > 0 && (
            <button
              type="button"
              onClick={() => setDetailOpen(true)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Ver detalle
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
          >
            Editar etiquetas
          </button>
          {isPreview && (
            <span className="text-xs text-amber-700/80">(solo simulación, no se guarda en DB)</span>
          )}
        </div>
      </div>

      <TagLeadDetailModal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        convItems={detailConvItems}
        personaItems={detailPersonaItems}
      />

      <Modal open={open} onClose={() => setOpen(false)} title="Etiquetas" wide>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate();
          }}
        >
          {convCategories.length > 0 && (
            <TagSection
              title="Conversación"
              categories={convCategories}
              selectedKeys={convKeys}
              onToggle={(cat, key) => setConvKeys(toggleTagKey(convKeys, cat, key))}
            />
          )}

          {(isPreview || personaId) && personaCategories.length > 0 && (
            <TagSection
              title="Persona / contacto"
              categories={personaCategories}
              selectedKeys={personaKeys}
              onToggle={(cat, key) => setPersonaKeys(toggleTagKey(personaKeys, cat, key))}
            />
          )}

          <FormActions
            onCancel={() => setOpen(false)}
            submitLabel={isPreview ? "Aplicar" : "Guardar"}
            loading={saveMut.isPending}
          />
        </form>
      </Modal>
    </>
  );
}

function TagSection({
  title,
  categories,
  selectedKeys,
  onToggle,
}: {
  title: string;
  categories: CatalogCategory[];
  selectedKeys: string[];
  onToggle: (category: CatalogCategory, tagKey: string) => void;
}) {
  return (
    <section className="mb-6">
      <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">{title}</h3>
      <div className="space-y-4">
        {categories.map((cat) => (
          <div key={cat.key} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">{cat.nombre}</span>
              <span className="text-xs text-slate-500">
                {cat.cardinality === "single" ? "una opción" : "varias"}
              </span>
            </div>
            {cat.descripcion && (
              <p className="mb-2 text-xs text-slate-600">{cat.descripcion}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {cat.tags.map((t) => {
                const active = selectedKeys.includes(t.key);
                return (
                  <div key={t.key} className="flex flex-col items-start gap-0.5">
                    <button
                      type="button"
                      onClick={() => onToggle(cat, t.key)}
                      className={cn(
                        "rounded-full px-3 py-1 text-sm font-medium transition-colors",
                        active
                          ? "bg-teal-600 text-white shadow-sm"
                          : "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100"
                      )}
                    >
                      {t.nombre}
                    </button>
                    {t.descripcion && (
                      <span className="max-w-[12rem] px-1 text-xs text-slate-500">{t.descripcion}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
