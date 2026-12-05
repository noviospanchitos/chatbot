"use client";

import { Modal } from "@/components/ui/Modal";
import type { EnrichedTagDetail } from "@/lib/tags/tag-catalog-ui";

function DetailSection({
  title,
  items,
}: {
  title: string;
  items: EnrichedTagDetail[];
}) {
  if (items.length === 0) return null;

  return (
    <section className="mb-6 last:mb-0">
      <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">{title}</h3>
      <div className="space-y-3">
        {items.map((item) => (
          <article
            key={item.tagKey}
            className="rounded-lg border border-slate-200 bg-slate-50 p-4"
          >
            <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {item.categoryNombre}
                </p>
                <p className="text-base font-semibold text-slate-900">{item.tagNombre}</p>
              </div>
              <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900 ring-1 ring-amber-200">
                {item.categoryNombre}: {item.tagNombre}
              </span>
            </div>

            {item.categoryDescripcion && (
              <div className="mb-2">
                <p className="text-xs font-semibold text-slate-600">Categoría</p>
                <p className="text-sm text-slate-700">{item.categoryDescripcion}</p>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-slate-600">Etiqueta</p>
              <p className="text-sm text-slate-700">
                {item.tagDescripcion ?? (
                  <span className="italic text-slate-400">Sin descripción</span>
                )}
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function TagLeadDetailModal({
  open,
  onClose,
  convItems,
  personaItems,
}: {
  open: boolean;
  onClose: () => void;
  convItems: EnrichedTagDetail[];
  personaItems: EnrichedTagDetail[];
}) {
  const empty = convItems.length === 0 && personaItems.length === 0;

  return (
    <Modal open={open} onClose={onClose} title="Detalle de etiquetas del lead" wide>
      {empty ? (
        <p className="text-sm text-slate-500">Este lead no tiene etiquetas asignadas.</p>
      ) : (
        <>
          <DetailSection title="Conversación" items={convItems} />
          <DetailSection title="Persona / contacto" items={personaItems} />
        </>
      )}
    </Modal>
  );
}
