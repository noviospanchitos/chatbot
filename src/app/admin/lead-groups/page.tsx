"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { FormActions, FormField, inputClass, textareaClass } from "@/components/ui/FormField";
import { PageHeader, btnPrimary, btnSecondary, btnDanger } from "@/components/ui/PageHeader";

type LeadGroup = {
  id: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  defaultBot: { id: number; nombre: string; slug: string } | null;
  _count: { members: number };
};

const emptyForm = { nombre: "", descripcion: "", activo: true };
const PAGE_SIZE = 25;

type LeadGroupsResponse = {
  total: number;
  page: number;
  limit: number;
  data: LeadGroup[];
};

export default function LeadGroupsPage() {
  const qc = useQueryClient();
  const [modal, setModal] = useState<"create" | "edit" | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["lead-groups", page],
    queryFn: async () => {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        page: String(page),
      });
      const res = await fetch(`/api/admin/lead-groups?${params}`);
      return res.json() as Promise<LeadGroupsResponse>;
    },
  });

  const total = data?.total ?? 0;

  useEffect(() => {
    if (data && data.data.length === 0 && page > 1 && total > 0) {
      setPage((p) => p - 1);
    }
  }, [data, page, total]);

  const saveMut = useMutation({
    mutationFn: async () => {
      const isEdit = modal === "edit" && editId;
      const url = isEdit ? `/api/admin/lead-groups/${editId}` : "/api/admin/lead-groups";
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: form.nombre,
          descripcion: form.descripcion || null,
          activo: form.activo,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lead-groups"] });
      setModal(null);
      setForm(emptyForm);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Error"),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/admin/lead-groups/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["lead-groups"] }),
  });

  function openCreate() {
    setForm(emptyForm);
    setEditId(null);
    setError("");
    setModal("create");
  }

  function openEdit(g: LeadGroup) {
    setEditId(g.id);
    setForm({
      nombre: g.nombre,
      descripcion: g.descripcion || "",
      activo: g.activo,
    });
    setError("");
    setModal("edit");
  }

  return (
    <div className="p-4 md:p-8">
      <PageHeader
        title="Grupos de leads"
        description="Agrupá contactos y asigná un bot a todas sus conversaciones abiertas."
        action={
          <button type="button" className={btnPrimary()} onClick={openCreate}>
            + Nuevo grupo
          </button>
        }
      />

      {isLoading && <p className="text-sm text-zinc-700">Cargando…</p>}

      <ul className="space-y-3">
        {(data?.data || []).map((g) => (
          <li
            key={g.id}
            className={`rounded-lg border p-4 ${
              g.activo ? "border-zinc-200 bg-white" : "border-zinc-200 bg-zinc-100 opacity-70"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Link
                  href={`/admin/lead-groups/${g.id}`}
                  className="font-semibold text-teal-700 hover:underline"
                >
                  {g.nombre}
                </Link>
                <p className="mt-1 text-sm text-zinc-700">
                  {g._count.members} miembro{g._count.members !== 1 ? "s" : ""}
                  {g.defaultBot ? ` · Bot: ${g.defaultBot.nombre}` : ""}
                </p>
                {g.descripcion && (
                  <p className="mt-1 text-sm text-zinc-500">{g.descripcion}</p>
                )}
              </div>
              <div className="flex gap-2">
                <Link href={`/admin/lead-groups/${g.id}`} className={btnSecondary()}>
                  Ver detalle
                </Link>
                <button type="button" className={btnSecondary()} onClick={() => openEdit(g)}>
                  Editar
                </button>
                <button
                  type="button"
                  className={btnDanger()}
                  onClick={() => {
                    if (confirm("¿Eliminar este grupo? Se quitarán los miembros.")) {
                      deleteMut.mutate(g.id);
                    }
                  }}
                >
                  Eliminar
                </button>
              </div>
            </div>
          </li>
        ))}
        {!isLoading && (data?.data?.length ?? 0) === 0 && (
          <li className="rounded-lg border border-zinc-200 px-4 py-8 text-center text-sm text-zinc-600">
            No hay grupos de leads
          </li>
        )}
      </ul>

      <Pagination
        page={page}
        limit={PAGE_SIZE}
        total={total}
        onPageChange={setPage}
      />

      <Modal
        open={modal !== null}
        onClose={() => setModal(null)}
        title={modal === "edit" ? "Editar grupo" : "Nuevo grupo"}
      >
        {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate();
          }}
        >
        <FormField label="Nombre">
          <input
            className={inputClass}
            value={form.nombre}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })}
          />
        </FormField>
        <FormField label="Descripción">
          <textarea
            className={textareaClass}
            rows={3}
            value={form.descripcion}
            onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
          />
        </FormField>
        <label className="mb-4 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.activo}
            onChange={(e) => setForm({ ...form, activo: e.target.checked })}
          />
          Grupo activo
        </label>
        <FormActions
          onCancel={() => setModal(null)}
          submitLabel={modal === "edit" ? "Guardar" : "Crear"}
          loading={saveMut.isPending}
        />
        </form>
      </Modal>
    </div>
  );
}
