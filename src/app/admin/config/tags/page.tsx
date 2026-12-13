"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { FormActions, FormField, inputClass, selectClass } from "@/components/ui/FormField";
import { PageHeader, btnPrimary, btnSecondary, btnDanger } from "@/components/ui/PageHeader";

type Tag = {
  id: number;
  key: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
};

type Category = {
  id: number;
  key: string;
  nombre: string;
  descripcion: string | null;
  scope: string;
  cardinality: string;
  activo: boolean;
  tags: Tag[];
};

const emptyCatForm = {
  key: "",
  nombre: "",
  descripcion: "",
  scope: "conversation" as "conversation" | "persona" | "both",
  cardinality: "single" as "single" | "multiple",
  activo: true,
};

const emptyTagForm = {
  categoryId: "",
  key: "",
  nombre: "",
  descripcion: "",
  activo: true,
};

export default function TagsConfigPage() {
  const qc = useQueryClient();
  const [catModal, setCatModal] = useState<"create" | "edit" | null>(null);
  const [tagModal, setTagModal] = useState<"create" | "edit" | null>(null);
  const [editCatId, setEditCatId] = useState<number | null>(null);
  const [editTagId, setEditTagId] = useState<number | null>(null);
  const [catForm, setCatForm] = useState(emptyCatForm);
  const [tagForm, setTagForm] = useState(emptyTagForm);
  const [error, setError] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["tag-categories"],
    queryFn: async () => {
      const res = await fetch("/api/admin/tag-categories");
      if (!res.ok) throw new Error("Error");
      return res.json() as Promise<{ data: Category[] }>;
    },
  });

  const saveCatMut = useMutation({
    mutationFn: async () => {
      const isEdit = catModal === "edit" && editCatId;
      const url = isEdit
        ? `/api/admin/tag-categories/${editCatId}`
        : "/api/admin/tag-categories";
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...catForm,
          descripcion: catForm.descripcion || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tag-categories"] });
      qc.invalidateQueries({ queryKey: ["tags-catalog"] });
      setCatModal(null);
      setCatForm(emptyCatForm);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Error"),
  });

  const deleteCatMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/admin/tag-categories/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tag-categories"] });
      qc.invalidateQueries({ queryKey: ["tags-catalog"] });
    },
  });

  const saveTagMut = useMutation({
    mutationFn: async () => {
      const isEdit = tagModal === "edit" && editTagId;
      const url = isEdit ? `/api/admin/tags/${editTagId}` : "/api/admin/tags";
      const body = isEdit
        ? {
            key: tagForm.key,
            nombre: tagForm.nombre,
            descripcion: tagForm.descripcion || null,
            activo: tagForm.activo,
          }
        : {
            categoryId: parseInt(tagForm.categoryId, 10),
            key: tagForm.key,
            nombre: tagForm.nombre,
            descripcion: tagForm.descripcion || null,
            activo: tagForm.activo,
          };
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tag-categories"] });
      qc.invalidateQueries({ queryKey: ["tags-catalog"] });
      setTagModal(null);
      setTagForm(emptyTagForm);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Error"),
  });

  const deleteTagMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/admin/tags/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tag-categories"] });
      qc.invalidateQueries({ queryKey: ["tags-catalog"] });
    },
  });

  function openCreateCat() {
    setCatForm(emptyCatForm);
    setEditCatId(null);
    setError("");
    setCatModal("create");
  }

  function openEditCat(cat: Category) {
    setEditCatId(cat.id);
    setCatForm({
      key: cat.key,
      nombre: cat.nombre,
      descripcion: cat.descripcion || "",
      scope: cat.scope as "conversation" | "persona" | "both",
      cardinality: cat.cardinality as "single" | "multiple",
      activo: cat.activo,
    });
    setError("");
    setCatModal("edit");
  }

  function openCreateTag(categoryId: number) {
    setTagForm({ ...emptyTagForm, categoryId: String(categoryId) });
    setEditTagId(null);
    setError("");
    setTagModal("create");
  }

  function openEditTag(tag: Tag, categoryId: number) {
    setEditTagId(tag.id);
    setTagForm({
      categoryId: String(categoryId),
      key: tag.key,
      nombre: tag.nombre,
      descripcion: tag.descripcion || "",
      activo: tag.activo,
    });
    setError("");
    setTagModal("edit");
  }

  return (
    <div className="p-4 md:p-8">
      <PageHeader
        title="Etiquetas"
        description="Catálogo de etiquetas para conversaciones y personas."
        action={
          <button type="button" className={btnPrimary()} onClick={openCreateCat}>
            + Nueva categoría
          </button>
        }
      />

      {isLoading && <p className="text-sm text-zinc-700">Cargando…</p>}

      <div className="space-y-8">
        {(data?.data || []).map((cat) => (
          <section
            key={cat.id}
            className={`rounded-lg border p-5 ${
              cat.activo ? "border-zinc-200 bg-zinc-50" : "border-zinc-200 bg-zinc-100 opacity-70"
            }`}
          >
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-950">
                  {cat.nombre}
                  {!cat.activo && (
                    <span className="ml-2 text-xs font-normal text-zinc-500">(inactiva)</span>
                  )}
                </h2>
                <p className="text-sm text-zinc-600">
                  {cat.key} · {cat.scope} · {cat.cardinality}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 sm:shrink-0">
                <button
                  type="button"
                  className={btnSecondary()}
                  onClick={() => openCreateTag(cat.id)}
                >
                  + Tag
                </button>
                <button type="button" className={btnSecondary()} onClick={() => openEditCat(cat)}>
                  Editar
                </button>
                {cat.activo && (
                  <button
                    type="button"
                    className={btnDanger()}
                    onClick={() => {
                      if (confirm("¿Desactivar esta categoría y sus tags?"))
                        deleteCatMut.mutate(cat.id);
                    }}
                  >
                    Desactivar
                  </button>
                )}
              </div>
            </div>
            <ul className="flex flex-wrap gap-2">
              {cat.tags
                .filter((t) => t.activo)
                .map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => openEditTag(t, cat.id)}
                      className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-900 shadow-sm hover:bg-zinc-50"
                      title={t.key}
                    >
                      {t.nombre}
                    </button>
                  </li>
                ))}
              {cat.tags.filter((t) => !t.activo).length > 0 && (
                <li className="self-center text-xs text-zinc-500">
                  +{cat.tags.filter((t) => !t.activo).length} inactivos
                </li>
              )}
            </ul>
          </section>
        ))}
      </div>

      <Modal
        open={catModal !== null}
        onClose={() => setCatModal(null)}
        title={catModal === "edit" ? "Editar categoría" : "Nueva categoría"}
      >
        {error && (
          <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveCatMut.mutate();
          }}
        >
          <FormField label="Key">
            <input
              className={inputClass}
              value={catForm.key}
              onChange={(e) => setCatForm({ ...catForm, key: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Nombre">
            <input
              className={inputClass}
              value={catForm.nombre}
              onChange={(e) => setCatForm({ ...catForm, nombre: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Descripción">
            <input
              className={inputClass}
              value={catForm.descripcion}
              onChange={(e) => setCatForm({ ...catForm, descripcion: e.target.value })}
            />
          </FormField>
          <FormField label="Scope">
            <select
              className={selectClass}
              value={catForm.scope}
              onChange={(e) =>
                setCatForm({
                  ...catForm,
                  scope: e.target.value as "conversation" | "persona" | "both",
                })
              }
            >
              <option value="conversation">conversation</option>
              <option value="persona">persona</option>
              <option value="both">both</option>
            </select>
          </FormField>
          <FormField label="Cardinality">
            <select
              className={selectClass}
              value={catForm.cardinality}
              onChange={(e) =>
                setCatForm({
                  ...catForm,
                  cardinality: e.target.value as "single" | "multiple",
                })
              }
            >
              <option value="single">single</option>
              <option value="multiple">multiple</option>
            </select>
          </FormField>
          <label className="mb-4 flex items-center gap-2 text-sm text-zinc-800">
            <input
              type="checkbox"
              checked={catForm.activo}
              onChange={(e) => setCatForm({ ...catForm, activo: e.target.checked })}
            />
            Activa
          </label>
          <FormActions
            onCancel={() => setCatModal(null)}
            submitLabel="Guardar"
            loading={saveCatMut.isPending}
          />
        </form>
      </Modal>

      <Modal
        open={tagModal !== null}
        onClose={() => setTagModal(null)}
        title={tagModal === "edit" ? "Editar etiqueta" : "Nueva etiqueta"}
      >
        {error && (
          <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveTagMut.mutate();
          }}
        >
          <FormField label="Key">
            <input
              className={inputClass}
              value={tagForm.key}
              onChange={(e) => setTagForm({ ...tagForm, key: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Nombre">
            <input
              className={inputClass}
              value={tagForm.nombre}
              onChange={(e) => setTagForm({ ...tagForm, nombre: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Descripción">
            <input
              className={inputClass}
              value={tagForm.descripcion}
              onChange={(e) => setTagForm({ ...tagForm, descripcion: e.target.value })}
            />
          </FormField>
          <label className="mb-4 flex items-center gap-2 text-sm text-zinc-800">
            <input
              type="checkbox"
              checked={tagForm.activo}
              onChange={(e) => setTagForm({ ...tagForm, activo: e.target.checked })}
            />
            Activa
          </label>
          {tagModal === "edit" && editTagId && (
            <div className="mb-4">
              <button
                type="button"
                className={btnDanger()}
                onClick={() => {
                  if (confirm("¿Desactivar esta etiqueta?")) {
                    deleteTagMut.mutate(editTagId);
                    setTagModal(null);
                  }
                }}
              >
                Desactivar etiqueta
              </button>
            </div>
          )}
          <FormActions
            onCancel={() => setTagModal(null)}
            submitLabel="Guardar"
            loading={saveTagMut.isPending}
          />
        </form>
      </Modal>
    </div>
  );
}
