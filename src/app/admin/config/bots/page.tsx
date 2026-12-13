"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import {
  FormActions,
  FormField,
  inputClass,
  selectClass,
  textareaClass,
} from "@/components/ui/FormField";
import { PageHeader, btnPrimary, btnSecondary, btnDanger } from "@/components/ui/PageHeader";

type Bot = {
  id: number;
  slug: string;
  nombre: string;
  model: string;
  version: string | null;
  activo: boolean;
  catalogUrl: string | null;
  catalogSyncedAt: string | null;
};

type ChannelBot = {
  id: number;
  channelId: number;
  botId: number;
  weight: number;
  experimentSlug: string | null;
  activo: boolean;
  channel: { id: number; nombre: string };
  bot: { id: number; nombre: string; slug: string };
};

type Channel = { id: number; nombre: string };

const emptyBotForm = {
  slug: "",
  nombre: "",
  promptText: "",
  taggingPromptText: "",
  model: "gpt-4.1-mini",
  version: "",
  activo: true,
  catalogUrl: "",
};

const emptyCbForm = {
  channelId: "",
  botId: "",
  weight: "50",
  experimentSlug: "",
};

export default function BotsConfigPage() {
  const qc = useQueryClient();
  const [botModal, setBotModal] = useState<"create" | "edit" | null>(null);
  const [cbModal, setCbModal] = useState<"create" | "edit" | null>(null);
  const [editBotId, setEditBotId] = useState<number | null>(null);
  const [editCbId, setEditCbId] = useState<number | null>(null);
  const [botForm, setBotForm] = useState(emptyBotForm);
  const [cbForm, setCbForm] = useState(emptyCbForm);
  const [error, setError] = useState("");

  const { data: botsData, isLoading } = useQuery({
    queryKey: ["bots", "all"],
    queryFn: async () => {
      const res = await fetch("/api/bots?all=1");
      return res.json() as Promise<{ data: Bot[] }>;
    },
  });

  const { data: cbData } = useQuery({
    queryKey: ["channel-bots"],
    queryFn: async () => {
      const res = await fetch("/api/channel-bots");
      return res.json() as Promise<{ data: ChannelBot[] }>;
    },
  });

  const { data: channelsData } = useQuery({
    queryKey: ["channels"],
    queryFn: async () => {
      const res = await fetch("/api/channels");
      return res.json() as Promise<{ data: Channel[] }>;
    },
  });

  const saveBotMut = useMutation({
    mutationFn: async () => {
      const isEdit = botModal === "edit" && editBotId;
      const url = isEdit ? `/api/bots/${editBotId}` : "/api/bots";
      const body = {
        ...botForm,
        version: botForm.version || null,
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
      qc.invalidateQueries({ queryKey: ["bots"] });
      setBotModal(null);
      setBotForm(emptyBotForm);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Error"),
  });

  const deleteBotMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/bots/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bots"] }),
  });

  const [syncMsg, setSyncMsg] = useState<{ botId: number; text: string; ok: boolean } | null>(null);
  const syncCatalogMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/bots/${id}/sync-catalog`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
      return json.data as { products: number; failed: number };
    },
    onSuccess: (data, id) => {
      setSyncMsg({
        botId: id,
        ok: true,
        text: `Catálogo actualizado: ${data.products} productos${data.failed ? ` (${data.failed} no se pudieron leer)` : ""}`,
      });
      qc.invalidateQueries({ queryKey: ["bots"] });
    },
    onError: (e, id) =>
      setSyncMsg({ botId: id, ok: false, text: e instanceof Error ? e.message : "Error" }),
  });

  const saveCbMut = useMutation({
    mutationFn: async () => {
      const isEdit = cbModal === "edit" && editCbId;
      const url = isEdit ? `/api/channel-bots/${editCbId}` : "/api/channel-bots";
      const body = isEdit
        ? {
            weight: parseInt(cbForm.weight, 10),
            experimentSlug: cbForm.experimentSlug || null,
          }
        : {
            channelId: parseInt(cbForm.channelId, 10),
            botId: parseInt(cbForm.botId, 10),
            weight: parseInt(cbForm.weight, 10),
            experimentSlug: cbForm.experimentSlug || null,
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
      qc.invalidateQueries({ queryKey: ["channel-bots"] });
      qc.invalidateQueries({ queryKey: ["channels"] });
      setCbModal(null);
      setCbForm(emptyCbForm);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Error"),
  });

  const deleteCbMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/channel-bots/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["channel-bots"] });
      qc.invalidateQueries({ queryKey: ["channels"] });
    },
  });

  function openCreateBot() {
    setBotForm(emptyBotForm);
    setEditBotId(null);
    setError("");
    setBotModal("create");
  }

  async function openEditBot(b: Bot) {
    setError("");
    setEditBotId(b.id);
    const res = await fetch(`/api/bots/${b.id}`);
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Error");
      return;
    }
    setBotForm({
      slug: json.data.slug,
      nombre: json.data.nombre,
      promptText: json.data.promptText,
      taggingPromptText: json.data.taggingPromptText || "",
      model: json.data.model,
      version: json.data.version || "",
      activo: json.data.activo,
      catalogUrl: json.data.catalogUrl || "",
    });
    setBotModal("edit");
  }

  function openCreateCb() {
    setCbForm(emptyCbForm);
    setEditCbId(null);
    setError("");
    setCbModal("create");
  }

  function openEditCb(cb: ChannelBot) {
    setEditCbId(cb.id);
    setCbForm({
      channelId: String(cb.channelId),
      botId: String(cb.botId),
      weight: String(cb.weight),
      experimentSlug: cb.experimentSlug || "",
    });
    setError("");
    setCbModal("edit");
  }

  return (
    <div className="p-4 md:p-8">
      <PageHeader
        title="Bots (A/B)"
        description="Variantes de prompt y pesos por canal."
        action={
          <button type="button" className={btnPrimary()} onClick={openCreateBot}>
            + Nuevo bot
          </button>
        }
      />

      {isLoading && <p className="text-sm text-zinc-700">Cargando…</p>}

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-600">
        Variantes
      </h2>
      <ul className="mb-10 space-y-3">
        {(botsData?.data || []).map((b) => (
          <li
            key={b.id}
            className={`rounded-lg border p-4 ${
              b.activo ? "border-zinc-200 bg-zinc-50" : "border-zinc-200 bg-zinc-100 opacity-70"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-zinc-950">
                  {b.nombre}
                  {!b.activo && (
                    <span className="ml-2 text-xs font-normal text-zinc-500">(inactivo)</span>
                  )}
                </div>
                <div className="text-sm text-zinc-700">
                  {b.slug} · {b.model}
                  {b.version ? ` · v${b.version}` : ""}
                </div>
                {b.catalogUrl && (
                  <div className="mt-1 text-xs text-zinc-600">
                    Tienda: {b.catalogUrl} ·{" "}
                    {b.catalogSyncedAt
                      ? `catálogo actualizado ${new Date(b.catalogSyncedAt).toLocaleString("es-AR")}`
                      : "catálogo sin sincronizar"}
                  </div>
                )}
                {syncMsg?.botId === b.id && (
                  <div className={`mt-1 text-xs ${syncMsg.ok ? "text-green-700" : "text-red-700"}`}>
                    {syncMsg.text}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2 sm:shrink-0">
                {b.catalogUrl && (
                  <button
                    type="button"
                    className={btnSecondary()}
                    disabled={syncCatalogMut.isPending}
                    onClick={() => {
                      setSyncMsg({ botId: b.id, ok: true, text: "Sincronizando… (puede tardar un minuto)" });
                      syncCatalogMut.mutate(b.id);
                    }}
                  >
                    {syncCatalogMut.isPending && syncCatalogMut.variables === b.id
                      ? "Sincronizando…"
                      : "Sincronizar catálogo"}
                  </button>
                )}
                <button type="button" className={btnSecondary()} onClick={() => openEditBot(b)}>
                  Editar
                </button>
                {b.activo && (
                  <button
                    type="button"
                    className={btnDanger()}
                    onClick={() => {
                      if (confirm("¿Desactivar este bot?")) deleteBotMut.mutate(b.id);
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

      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-600">
          Asignación A/B por canal
        </h2>
        <button type="button" className={btnSecondary()} onClick={openCreateCb}>
          + Asignar bot a canal
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-zinc-200">
        <table className="w-full min-w-[36rem] text-sm">
          <thead className="bg-zinc-100">
            <tr className="text-left">
              <th className="px-4 py-3 font-semibold text-zinc-900">Canal</th>
              <th className="px-4 py-3 font-semibold text-zinc-900">Bot</th>
              <th className="px-4 py-3 font-semibold text-zinc-900">Peso %</th>
              <th className="px-4 py-3 font-semibold text-zinc-900">Experimento</th>
              <th className="px-4 py-3 font-semibold text-zinc-900">Acciones</th>
            </tr>
          </thead>
          <tbody className="bg-white">
            {(cbData?.data || []).map((cb) => (
              <tr key={cb.id} className="border-t border-zinc-100">
                <td className="px-4 py-3 text-zinc-950">{cb.channel.nombre}</td>
                <td className="px-4 py-3 text-zinc-800">{cb.bot.nombre}</td>
                <td className="px-4 py-3 text-zinc-800">{cb.weight}%</td>
                <td className="px-4 py-3 text-zinc-600">{cb.experimentSlug || "—"}</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    className={btnSecondary("mr-2")}
                    onClick={() => openEditCb(cb)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className={btnDanger()}
                    onClick={() => {
                      if (confirm("¿Eliminar esta asignación?")) deleteCbMut.mutate(cb.id);
                    }}
                  >
                    Quitar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={botModal !== null}
        onClose={() => setBotModal(null)}
        title={botModal === "edit" ? "Editar bot" : "Nuevo bot"}
        wide
      >
        {error && (
          <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveBotMut.mutate();
          }}
        >
          <FormField label="Slug">
            <input
              className={inputClass}
              value={botForm.slug}
              onChange={(e) => setBotForm({ ...botForm, slug: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Nombre">
            <input
              className={inputClass}
              value={botForm.nombre}
              onChange={(e) => setBotForm({ ...botForm, nombre: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Modelo">
            <input
              className={inputClass}
              value={botForm.model}
              onChange={(e) => setBotForm({ ...botForm, model: e.target.value })}
            />
          </FormField>
          <FormField label="Versión (opcional)">
            <input
              className={inputClass}
              value={botForm.version}
              onChange={(e) => setBotForm({ ...botForm, version: e.target.value })}
            />
          </FormField>
          <FormField
            label="URL de la tienda (Tiendanube, opcional)"
            hint="Si la completás, el bot recibe el catálogo con stock real por talle. Se actualiza automáticamente o con el botón Sincronizar catálogo."
          >
            <input
              type="url"
              className={inputClass}
              value={botForm.catalogUrl}
              onChange={(e) => setBotForm({ ...botForm, catalogUrl: e.target.value })}
              placeholder="https://mitienda.mitiendanube.com/"
            />
          </FormField>
          <FormField label="Prompt (ventas)">
            <textarea
              className={textareaClass}
              rows={10}
              value={botForm.promptText}
              onChange={(e) => setBotForm({ ...botForm, promptText: e.target.value })}
              required
            />
          </FormField>
          <FormField
            label="Prompt de etiquetado"
            hint="Instrucciones para auto-etiquetar conversaciones. Si está vacío, se genera a partir del prompt de ventas."
          >
            <textarea
              className={textareaClass}
              rows={10}
              value={botForm.taggingPromptText}
              onChange={(e) => setBotForm({ ...botForm, taggingPromptText: e.target.value })}
              placeholder="Clasificador CRM: fase, perfil, temperatura, segmento…"
            />
          </FormField>
          <label className="mb-4 flex items-center gap-2 text-sm text-zinc-800">
            <input
              type="checkbox"
              checked={botForm.activo}
              onChange={(e) => setBotForm({ ...botForm, activo: e.target.checked })}
            />
            Activo
          </label>
          <FormActions
            onCancel={() => setBotModal(null)}
            submitLabel="Guardar"
            loading={saveBotMut.isPending}
          />
        </form>
      </Modal>

      <Modal
        open={cbModal !== null}
        onClose={() => setCbModal(null)}
        title={cbModal === "edit" ? "Editar asignación" : "Asignar bot a canal"}
      >
        {error && (
          <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveCbMut.mutate();
          }}
        >
          {cbModal === "create" && (
            <>
              <FormField label="Canal">
                <select
                  className={selectClass}
                  value={cbForm.channelId}
                  onChange={(e) => setCbForm({ ...cbForm, channelId: e.target.value })}
                  required
                >
                  <option value="">Seleccionar…</option>
                  {(channelsData?.data || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Bot">
                <select
                  className={selectClass}
                  value={cbForm.botId}
                  onChange={(e) => setCbForm({ ...cbForm, botId: e.target.value })}
                  required
                >
                  <option value="">Seleccionar…</option>
                  {(botsData?.data || [])
                    .filter((b) => b.activo)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nombre}
                      </option>
                    ))}
                </select>
              </FormField>
            </>
          )}
          <FormField label="Peso (%)" hint="Suma de pesos por canal suele ser 100">
            <input
              type="number"
              min={1}
              className={inputClass}
              value={cbForm.weight}
              onChange={(e) => setCbForm({ ...cbForm, weight: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Slug de experimento (opcional)">
            <input
              className={inputClass}
              value={cbForm.experimentSlug}
              onChange={(e) => setCbForm({ ...cbForm, experimentSlug: e.target.value })}
            />
          </FormField>
          <FormActions
            onCancel={() => setCbModal(null)}
            submitLabel="Guardar"
            loading={saveCbMut.isPending}
          />
        </form>
      </Modal>
    </div>
  );
}
