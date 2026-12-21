"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { FormActions, FormField, inputClass } from "@/components/ui/FormField";
import { PageHeader, btnPrimary, btnSecondary, btnDanger } from "@/components/ui/PageHeader";

type Channel = {
  id: number;
  slug: string;
  nombre: string;
  kapsoPhoneNumberId: string;
  activo: boolean;
  channelBots?: Array<{
    id: number;
    weight: number;
    bot: { nombre: string; slug: string };
  }>;
};

const emptyForm = {
  slug: "",
  nombre: "",
  kapsoPhoneNumberId: "",
  activo: true,
};

export default function ChannelsConfigPage() {
  const qc = useQueryClient();
  const [modal, setModal] = useState<"create" | "edit" | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["channels", "all"],
    queryFn: async () => {
      const res = await fetch("/api/channels?all=1");
      if (!res.ok) throw new Error("Error");
      return res.json() as Promise<{ data: Channel[] }>;
    },
  });

  const saveMut = useMutation({
    mutationFn: async () => {
      const isEdit = modal === "edit" && editId;
      const url = isEdit ? `/api/channels/${editId}` : "/api/channels";
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["channels"] });
      setModal(null);
      setForm(emptyForm);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Error"),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/channels/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["channels"] }),
  });

  function openCreate() {
    setForm(emptyForm);
    setEditId(null);
    setError("");
    setModal("create");
  }

  async function openEdit(c: Channel) {
    setError("");
    setEditId(c.id);
    const res = await fetch(`/api/channels/${c.id}`);
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Error");
      return;
    }
    setForm({
      slug: json.data.slug,
      nombre: json.data.nombre,
      kapsoPhoneNumberId: json.data.kapsoPhoneNumberId,
      activo: json.data.activo,
    });
    setModal("edit");
  }

  return (
    <div className="p-4 md:p-8">
      <PageHeader
        title="Canales"
        description="Líneas de WhatsApp conectadas a Kapso o Zernio."
        action={
          <button type="button" className={btnPrimary()} onClick={openCreate}>
            + Nuevo canal
          </button>
        }
      />

      {isLoading && <p className="text-sm text-zinc-700">Cargando…</p>}

      <ul className="space-y-3">
        {(data?.data || []).map((c) => (
          <li
            key={c.id}
            className={`rounded-lg border p-4 ${
              c.activo ? "border-zinc-200 bg-zinc-50" : "border-zinc-200 bg-zinc-100 opacity-70"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-zinc-950">
                  {c.nombre}
                  {!c.activo && (
                    <span className="ml-2 text-xs font-normal text-zinc-500">(inactivo)</span>
                  )}
                </div>
                <div className="text-sm text-zinc-700">{c.slug}</div>
                <div className="mt-1 font-mono text-xs text-zinc-600">
                  ID: {c.kapsoPhoneNumberId}
                </div>
                {c.channelBots && c.channelBots.length > 0 && (
                  <div className="mt-2 text-xs text-zinc-600">
                    Bots:{" "}
                    {c.channelBots.map((cb) => `${cb.bot.nombre} (${cb.weight}%)`).join(" · ")}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2 sm:shrink-0">
                <button type="button" className={btnSecondary()} onClick={() => openEdit(c)}>
                  Editar
                </button>
                {c.activo && (
                  <button
                    type="button"
                    className={btnDanger()}
                    onClick={() => {
                      if (confirm("¿Desactivar este canal?")) deleteMut.mutate(c.id);
                    }}
                  >
                    Desactivar
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      <Modal
        open={modal !== null}
        onClose={() => setModal(null)}
        title={modal === "edit" ? "Editar canal" : "Nuevo canal"}
      >
        {error && (
          <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate();
          }}
        >
          <FormField label="Slug" hint="Identificador único, ej: rocio-principal">
            <input
              className={inputClass}
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Nombre">
            <input
              className={inputClass}
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              required
            />
          </FormField>
          <FormField label="ID del canal (Kapso: Phone Number ID · Zernio: ID de la cuenta)">
            <input
              className={inputClass}
              value={form.kapsoPhoneNumberId}
              onChange={(e) => setForm({ ...form, kapsoPhoneNumberId: e.target.value })}
              required
            />
          </FormField>
          <label className="mb-4 flex items-center gap-2 text-sm text-zinc-800">
            <input
              type="checkbox"
              checked={form.activo}
              onChange={(e) => setForm({ ...form, activo: e.target.checked })}
            />
            Activo
          </label>
          <FormActions
            onCancel={() => setModal(null)}
            submitLabel="Guardar"
            loading={saveMut.isPending}
          />
        </form>
      </Modal>
    </div>
  );
}
