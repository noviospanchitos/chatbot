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

type Settings = {
  enabled: boolean;
  pauseOnHandoff: boolean;
  requireAgentOn: boolean;
};

type Rule = {
  id: number;
  nombre: string;
  activo: boolean;
  orden: number;
  scope: "global" | "group";
  leadGroupId: number | null;
  channelId: number | null;
  delayMinutes: number;
  contentMode: "template" | "ai";
  messageTemplate: string | null;
  aiPromptAddon: string | null;
  botId: number | null;
  leadGroup: { id: number; nombre: string } | null;
  channel: { id: number; nombre: string } | null;
  bot: { id: number; nombre: string; slug: string } | null;
};

type LeadGroup = { id: number; nombre: string };
type Channel = { id: number; nombre: string };
type Bot = { id: number; nombre: string; slug: string };

const emptyRuleForm = {
  nombre: "",
  activo: true,
  orden: "1",
  scope: "global" as "global" | "group",
  leadGroupId: "",
  channelId: "",
  delayMinutes: "120",
  contentMode: "template" as "template" | "ai",
  messageTemplate: "Hola {{nombre}}, ¿pudiste ver mi mensaje?",
  aiPromptAddon: "",
  botId: "",
};

export default function FollowUpsConfigPage() {
  const qc = useQueryClient();
  const [ruleModal, setRuleModal] = useState<"create" | "edit" | null>(null);
  const [editRuleId, setEditRuleId] = useState<number | null>(null);
  const [ruleForm, setRuleForm] = useState(emptyRuleForm);
  const [error, setError] = useState("");

  const { data: settingsData } = useQuery({
    queryKey: ["auto-message-settings"],
    queryFn: async () => {
      const res = await fetch("/api/admin/auto-message-settings");
      return res.json() as Promise<{ data: Settings }>;
    },
  });

  const { data: rulesData, isLoading } = useQuery({
    queryKey: ["auto-message-rules"],
    queryFn: async () => {
      const res = await fetch("/api/admin/auto-message-rules");
      return res.json() as Promise<{ data: Rule[] }>;
    },
  });

  const { data: groupsData } = useQuery({
    queryKey: ["lead-groups", "all"],
    queryFn: async () => {
      const res = await fetch("/api/admin/lead-groups?all=1");
      return res.json() as Promise<{ data: LeadGroup[] }>;
    },
  });

  const { data: channelsData } = useQuery({
    queryKey: ["channels"],
    queryFn: async () => {
      const res = await fetch("/api/channels");
      return res.json() as Promise<{ data: Channel[] }>;
    },
  });

  const { data: botsData } = useQuery({
    queryKey: ["bots", "all"],
    queryFn: async () => {
      const res = await fetch("/api/bots?all=1");
      return res.json() as Promise<{ data: Bot[] }>;
    },
  });

  const saveSettingsMut = useMutation({
    mutationFn: async (patch: Partial<Settings>) => {
      const res = await fetch("/api/admin/auto-message-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["auto-message-settings"] }),
  });

  const saveRuleMut = useMutation({
    mutationFn: async () => {
      const isEdit = ruleModal === "edit" && editRuleId;
      const url = isEdit
        ? `/api/admin/auto-message-rules/${editRuleId}`
        : "/api/admin/auto-message-rules";
      const body = {
        nombre: ruleForm.nombre,
        activo: ruleForm.activo,
        orden: parseInt(ruleForm.orden, 10),
        scope: ruleForm.scope,
        leadGroupId:
          ruleForm.scope === "group" ? parseInt(ruleForm.leadGroupId, 10) : null,
        channelId: ruleForm.channelId ? parseInt(ruleForm.channelId, 10) : null,
        delayMinutes: parseInt(ruleForm.delayMinutes, 10),
        contentMode: ruleForm.contentMode,
        messageTemplate:
          ruleForm.contentMode === "template" ? ruleForm.messageTemplate : null,
        aiPromptAddon:
          ruleForm.contentMode === "ai" ? ruleForm.aiPromptAddon || null : null,
        botId: ruleForm.botId ? parseInt(ruleForm.botId, 10) : null,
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
      qc.invalidateQueries({ queryKey: ["auto-message-rules"] });
      setRuleModal(null);
      setRuleForm(emptyRuleForm);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Error"),
  });

  const deleteRuleMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/admin/auto-message-rules/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["auto-message-rules"] }),
  });

  function openCreateRule() {
    setRuleForm(emptyRuleForm);
    setEditRuleId(null);
    setError("");
    setRuleModal("create");
  }

  function openEditRule(r: Rule) {
    setEditRuleId(r.id);
    setRuleForm({
      nombre: r.nombre,
      activo: r.activo,
      orden: String(r.orden),
      scope: r.scope,
      leadGroupId: r.leadGroupId ? String(r.leadGroupId) : "",
      channelId: r.channelId ? String(r.channelId) : "",
      delayMinutes: String(r.delayMinutes),
      contentMode: r.contentMode,
      messageTemplate: r.messageTemplate || "",
      aiPromptAddon: r.aiPromptAddon || "",
      botId: r.botId ? String(r.botId) : "",
    });
    setError("");
    setRuleModal("edit");
  }

  const settings = settingsData?.data;

  return (
    <div className="p-4 md:p-8">
      <PageHeader
        title="Seguimiento 24h"
        description="Mensajes automáticos si el lead no responde, dentro de la ventana de WhatsApp."
        action={
          <button type="button" className={btnPrimary()} onClick={openCreateRule}>
            + Nueva regla
          </button>
        }
      />

      {settings && (
        <section className="mb-8 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-600">
            Configuración global
          </h2>
          <div className="flex flex-col gap-3">
            <label className="flex items-center gap-2 text-sm text-zinc-800">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => saveSettingsMut.mutate({ enabled: e.target.checked })}
              />
              Seguimiento automático activo
            </label>
            <label className="flex items-center gap-2 text-sm text-zinc-800">
              <input
                type="checkbox"
                checked={settings.pauseOnHandoff}
                onChange={(e) =>
                  saveSettingsMut.mutate({ pauseOnHandoff: e.target.checked })
                }
              />
              Pausar seguimiento si la conversación fue derivada a un humano (handoff)
            </label>
            <label className="flex items-center gap-2 text-sm text-zinc-800">
              <input
                type="checkbox"
                checked={settings.requireAgentOn}
                onChange={(e) =>
                  saveSettingsMut.mutate({ requireAgentOn: e.target.checked })
                }
              />
              Solo si el bot está activo en Configuración → Bots
            </label>
          </div>
          <p className="mt-3 text-xs text-zinc-500">
            Para ejecutar el job: en Railway/`.env` definí{" "}
            <code className="rounded bg-zinc-200 px-1">AUTO_MESSAGES_CRON_ENABLED=true</code> y
            reiniciá el servicio (cron interno al arrancar) o programá un cron externo que llame{" "}
            <code className="rounded bg-zinc-200 px-1">POST /api/cron/auto-messages</code> con{" "}
            <code className="rounded bg-zinc-200 px-1">CRON_SECRET</code>.
          </p>
          {!settings.enabled && (
            <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              El seguimiento está desactivado: activá la casilla de arriba para que el cron envíe
              mensajes.
            </p>
          )}
          {settings.pauseOnHandoff && (
            <p className="mt-2 text-xs text-zinc-600">
              Si asignás un agente humano, el seguimiento se pausa. Volvé a &quot;Sin asignar&quot; en
              el chat para reactivarlo.
            </p>
          )}
        </section>
      )}

      {isLoading && <p className="text-sm text-zinc-700">Cargando reglas…</p>}

      <ul className="space-y-3">
        {(rulesData?.data || []).map((r) => (
          <li
            key={r.id}
            className={`rounded-lg border p-4 ${
              r.activo ? "border-zinc-200 bg-white" : "border-zinc-200 bg-zinc-100 opacity-70"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-zinc-950">
                  {r.nombre}
                  <span className="ml-2 text-xs font-normal text-zinc-500">
                    orden {r.orden} · {r.delayMinutes} min
                  </span>
                </div>
                <p className="mt-1 text-sm text-zinc-700">
                  {r.scope === "global" ? "Global" : `Grupo: ${r.leadGroup?.nombre || r.leadGroupId}`}
                  {r.channel ? ` · Canal: ${r.channel.nombre}` : ""}
                  {" · "}
                  {r.contentMode === "template" ? "Plantilla" : "IA"}
                  {r.bot ? ` · Bot: ${r.bot.nombre}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" className={btnSecondary()} onClick={() => openEditRule(r)}>
                  Editar
                </button>
                <button
                  type="button"
                  className={btnDanger()}
                  onClick={() => {
                    if (confirm("¿Eliminar esta regla?")) deleteRuleMut.mutate(r.id);
                  }}
                >
                  Eliminar
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <Modal
        open={ruleModal !== null}
        onClose={() => setRuleModal(null)}
        title={ruleModal === "edit" ? "Editar regla" : "Nueva regla"}
        wide
      >
        {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveRuleMut.mutate();
          }}
        >
        <FormField label="Nombre">
          <input
            className={inputClass}
            value={ruleForm.nombre}
            onChange={(e) => setRuleForm({ ...ruleForm, nombre: e.target.value })}
          />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Orden">
            <input
              type="number"
              className={inputClass}
              value={ruleForm.orden}
              onChange={(e) => setRuleForm({ ...ruleForm, orden: e.target.value })}
            />
          </FormField>
          <FormField label="Delay (minutos sin respuesta)">
            <input
              type="number"
              className={inputClass}
              value={ruleForm.delayMinutes}
              onChange={(e) => setRuleForm({ ...ruleForm, delayMinutes: e.target.value })}
            />
          </FormField>
        </div>
        <FormField label="Alcance">
          <select
            className={selectClass}
            value={ruleForm.scope}
            onChange={(e) =>
              setRuleForm({ ...ruleForm, scope: e.target.value as "global" | "group" })
            }
          >
            <option value="global">Global</option>
            <option value="group">Por grupo de leads</option>
          </select>
        </FormField>
        {ruleForm.scope === "group" && (
          <FormField label="Grupo">
            <select
              className={selectClass}
              value={ruleForm.leadGroupId}
              onChange={(e) => setRuleForm({ ...ruleForm, leadGroupId: e.target.value })}
            >
              <option value="">Seleccionar…</option>
              {(groupsData?.data || []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nombre}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <FormField label="Canal (opcional)">
          <select
            className={selectClass}
            value={ruleForm.channelId}
            onChange={(e) => setRuleForm({ ...ruleForm, channelId: e.target.value })}
          >
            <option value="">Todos</option>
            {(channelsData?.data || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Modo de contenido">
          <select
            className={selectClass}
            value={ruleForm.contentMode}
            onChange={(e) =>
              setRuleForm({ ...ruleForm, contentMode: e.target.value as "template" | "ai" })
            }
          >
            <option value="template">Plantilla fija</option>
            <option value="ai">Generado con IA</option>
          </select>
        </FormField>
        {ruleForm.contentMode === "template" ? (
          <FormField label="Mensaje ({{nombre}}, {{telefono}})">
            <textarea
              className={textareaClass}
              rows={4}
              value={ruleForm.messageTemplate}
              onChange={(e) => setRuleForm({ ...ruleForm, messageTemplate: e.target.value })}
            />
          </FormField>
        ) : (
          <>
            <FormField label="Instrucción extra para IA (opcional)">
              <textarea
                className={textareaClass}
                rows={3}
                value={ruleForm.aiPromptAddon}
                onChange={(e) => setRuleForm({ ...ruleForm, aiPromptAddon: e.target.value })}
              />
            </FormField>
            <FormField label="Bot para IA (opcional)">
              <select
                className={selectClass}
                value={ruleForm.botId}
                onChange={(e) => setRuleForm({ ...ruleForm, botId: e.target.value })}
              >
                <option value="">Usar bot de la conversación</option>
                {(botsData?.data || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nombre}
                  </option>
                ))}
              </select>
            </FormField>
          </>
        )}
        <label className="mb-4 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={ruleForm.activo}
            onChange={(e) => setRuleForm({ ...ruleForm, activo: e.target.checked })}
          />
          Regla activa
        </label>
        <FormActions
          onCancel={() => setRuleModal(null)}
          submitLabel={ruleModal === "edit" ? "Guardar" : "Crear"}
          loading={saveRuleMut.isPending}
        />
        </form>
      </Modal>
    </div>
  );
}