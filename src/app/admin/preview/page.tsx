"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { readApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { ConversationTagEditor } from "@/components/conversations/ConversationTagEditor";
import {
  PREVIEW_PERSONA_NAME,
  PREVIEW_PHONE_DISPLAY,
  PREVIEW_SEED_CONV_TAG_KEYS,
  PREVIEW_SEED_MESSAGES,
  PREVIEW_SEED_PERSONA_TAG_KEYS,
} from "@/lib/preview/constants";
import { exportConversationTxt } from "@/lib/messages/export-conversation-txt";
import {
  assignmentsFromKeys,
  tagLabel,
  type CatalogCategory,
} from "@/lib/tags/tag-catalog-ui";

type PreviewMessage = {
  id: string;
  direction: "inbound" | "outbound";
  senderType: "persona" | "human_agent" | "bot";
  body: string;
  sentAt: string;
  senderLabel: string;
};

type ComposeAs = "agent" | "client";

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString("es-AR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function newId() {
  return `prev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function seedMessages(): PreviewMessage[] {
  const now = Date.now();
  return PREVIEW_SEED_MESSAGES.map((m, i) => ({
    ...m,
    sentAt: new Date(now - (PREVIEW_SEED_MESSAGES.length - i) * 60_000).toISOString(),
  }));
}

export default function PreviewChatPage() {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<PreviewMessage[]>(seedMessages);
  const [text, setText] = useState("");
  // En celular, botones y etiquetas quedan plegados para dejar lugar al chat
  const [showTools, setShowTools] = useState(false);
  const [composeAs, setComposeAs] = useState<ComposeAs>("agent");
  const [botId, setBotId] = useState<number | "">("");
  const [agentOn, setAgentOn] = useState(true);
  const [assignedUser, setAssignedUser] = useState("");
  const [convTagKeys, setConvTagKeys] = useState<string[]>(PREVIEW_SEED_CONV_TAG_KEYS);
  const [personaTagKeys, setPersonaTagKeys] = useState<string[]>(PREVIEW_SEED_PERSONA_TAG_KEYS);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: botsData } = useQuery({
    queryKey: ["bots-preview"],
    queryFn: async () => {
      const res = await fetch("/api/bots");
      return res.json() as Promise<{ data: Array<{ id: number; nombre: string; slug: string }> }>;
    },
  });

  const { data: channelsData } = useQuery({
    queryKey: ["channels-preview"],
    queryFn: async () => {
      const res = await fetch("/api/channels");
      return res.json() as Promise<{ data: Array<{ id: number; nombre: string }> }>;
    },
  });

  const { data: catalog } = useQuery({
    queryKey: ["tags-catalog"],
    queryFn: async () => {
      const res = await fetch("/api/tags/catalog");
      return res.json() as Promise<{ categories: CatalogCategory[] }>;
    },
  });

  const { data: usersData } = useQuery({
    queryKey: ["users"],
    queryFn: async () => {
      const res = await fetch("/api/admin/users");
      if (!res.ok) return { data: [] };
      return res.json() as Promise<{ data: Array<{ id: number; nombre: string }> }>;
    },
  });

  useEffect(() => {
    const first = botsData?.data?.[0];
    if (first && botId === "") setBotId(first.id);
  }, [botsData, botId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const selectedBot = botsData?.data?.find((b) => b.id === botId);
  const channelName = channelsData?.data?.[0]?.nombre || "Línea principal";

  const botReplyMut = useMutation({
    mutationFn: async () => {
      if (!botId) throw new Error("Elegí un bot");
      const res = await fetch("/api/preview/bot-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botId,
          messages: messages.map((m) => ({
            direction: m.direction,
            senderType: m.senderType,
            body: m.body,
          })),
        }),
      });
      if (!res.ok) throw new Error(await readApiError(res, "Error al generar respuesta"));
      return res.json() as Promise<{ text: string }>;
    },
    onSuccess: (data) => {
      appendMessage({
        direction: "outbound",
        senderType: "bot",
        body: data.text,
        senderLabel: selectedBot?.nombre || "Bot",
      });
      setActionError(null);
    },
    onError: (e) => setActionError(e instanceof Error ? e.message : "Error"),
  });

  const autoTagMut = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/preview/auto-tag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botId: botId || undefined,
          messages: messages.map((m) => ({
            direction: m.direction,
            senderType: m.senderType,
            body: m.body,
          })),
        }),
      });
      if (!res.ok) throw new Error(await readApiError(res, "No se pudo auto-etiquetar"));
      return res.json() as Promise<{
        conversation_tag_keys: string[];
        persona_tag_keys: string[];
      }>;
    },
    onSuccess: (data) => {
      setConvTagKeys(data.conversation_tag_keys);
      setPersonaTagKeys(data.persona_tag_keys);
      setActionError(null);
    },
    onError: (e) => setActionError(e instanceof Error ? e.message : "Error al auto-etiquetar"),
  });

  function appendMessage(partial: Omit<PreviewMessage, "id" | "sentAt">) {
    setMessages((prev) => [
      ...prev,
      { ...partial, id: newId(), sentAt: new Date().toISOString() },
    ]);
  }

  function handleSend() {
    const t = text.trim();
    if (!t) return;

    if (composeAs === "client") {
      appendMessage({
        direction: "inbound",
        senderType: "persona",
        body: t,
        senderLabel: "Cliente",
      });
      setText("");
      setActionError(null);
      if (agentOn && botId) {
        setTimeout(() => botReplyMut.mutate(), 300);
      }
    } else {
      appendMessage({
        direction: "outbound",
        senderType: "human_agent",
        body: t,
        senderLabel: assignedUser
          ? usersData?.data?.find((u) => String(u.id) === assignedUser)?.nombre || "Agente"
          : "Agente",
      });
      setText("");
      setActionError(null);
    }
  }

  function handleExportTxt() {
    const categories = catalog?.categories || [];
    const convCats = categories.filter((c) => c.scope === "conversation" || c.scope === "both");
    const personaCats = categories.filter((c) => c.scope === "persona" || c.scope === "both");
    const tagLabels = [
      ...assignmentsFromKeys(convTagKeys, convCats),
      ...assignmentsFromKeys(personaTagKeys, personaCats),
    ].map(tagLabel);

    exportConversationTxt(
      {
        contactName: PREVIEW_PERSONA_NAME,
        phone: PREVIEW_PHONE_DISPLAY,
        channel: channelName,
        bot: selectedBot?.nombre,
        tags: tagLabels,
        preview: true,
      },
      messages.map((m) => ({
        sentAt: m.sentAt,
        direction: m.direction,
        senderType: m.senderType,
        body: m.body,
        senderLabel: m.senderLabel,
      }))
    );
  }

  function resetChat() {
    setMessages(seedMessages());
    setConvTagKeys(PREVIEW_SEED_CONV_TAG_KEYS);
    setPersonaTagKeys(PREVIEW_SEED_PERSONA_TAG_KEYS);
    setText("");
    setActionError(null);
    setAssignedUser("");
  }

  return (
    <div className="preview-shell flex h-[calc(100dvh-3.5rem)] flex-col md:h-screen">
      <div className="preview-banner shrink-0 px-4 py-1.5 text-center text-xs font-bold tracking-wide text-amber-950 md:py-2 md:text-sm">
        MODO PREVIEW — Simulación local · No se envía nada a Kapso / WhatsApp
      </div>

      <div className="flex min-h-0 flex-1 flex-col bg-white">
        <header className="max-h-[60%] shrink-0 overflow-y-auto border-b border-slate-200 bg-white px-4 py-3 shadow-sm md:max-h-none md:overflow-visible md:px-6 md:py-4">
          <Link
            href="/admin/inbox"
            className="text-sm font-semibold text-teal-700 hover:text-teal-900"
          >
            ← Inbox
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="preview-badge">PREVIEW</span>
            <h1 className="text-xl font-bold text-slate-900">{PREVIEW_PERSONA_NAME}</h1>
          </div>
          <p className="text-sm text-slate-500">{PREVIEW_PHONE_DISPLAY}</p>

          <button
            type="button"
            onClick={() => setShowTools((v) => !v)}
            aria-expanded={showTools}
            className="mt-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 md:hidden"
          >
            {showTools ? "Ocultar opciones ▴" : "Opciones ▾ (bot, etiquetas…)"}
          </button>

          <div className={cn(showTools ? "block" : "hidden", "md:block")}>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="badge badge-channel">{channelName}</span>
            <select
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 shadow-sm"
              value={botId}
              onChange={(e) => setBotId(e.target.value ? parseInt(e.target.value, 10) : "")}
            >
              {(botsData?.data || []).map((b) => (
                <option key={b.id} value={b.id}>
                  Bot: {b.nombre}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setAgentOn((v) => !v)}
              className={cn(
                "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                agentOn ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
              )}
            >
              Agente IA {agentOn ? "ON" : "OFF"}
            </button>

            <select
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 shadow-sm"
              value={assignedUser}
              onChange={(e) => setAssignedUser(e.target.value)}
            >
              <option value="">Sin asignar</option>
              {(usersData?.data || []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => autoTagMut.mutate()}
              disabled={autoTagMut.isPending}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              {autoTagMut.isPending ? "Etiquetando…" : "Auto-etiquetar"}
            </button>

            <button
              type="button"
              onClick={() => botReplyMut.mutate()}
              disabled={!agentOn || botReplyMut.isPending || !botId}
              className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-sm font-semibold text-violet-900 hover:bg-violet-100 disabled:opacity-50"
            >
              {botReplyMut.isPending ? "Generando…" : "Probar bot"}
            </button>

            <button
              type="button"
              onClick={resetChat}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              Reiniciar
            </button>
            <button
              type="button"
              onClick={handleExportTxt}
              disabled={messages.length === 0}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              Exportar TXT
            </button>
          </div>

          <ConversationTagEditor
            mode="preview"
            previewConvKeys={convTagKeys}
            previewPersonaKeys={personaTagKeys}
            onPreviewTagsChange={(conv, persona) => {
              setConvTagKeys(conv);
              setPersonaTagKeys(persona);
            }}
            onError={setActionError}
          />
          </div>

          {actionError && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
              {actionError}
            </p>
          )}
        </header>

        <div
          className="chat-thread flex-1 overflow-y-auto px-4 py-6 sm:px-6"
          style={{ background: "var(--chat-area-bg)" }}
        >
          <div className="mx-auto max-w-3xl space-y-4">
            {messages.length === 0 && (
              <p className="text-center text-sm text-slate-500">Sin mensajes aún</p>
            )}
            {messages.map((m) => {
              const inbound = m.direction === "inbound";
              return (
                <div
                  key={m.id}
                  className={cn("flex", inbound ? "justify-start" : "justify-end")}
                >
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed sm:max-w-[75%]",
                      inbound
                        ? "chat-bubble-inbound rounded-bl-md"
                        : m.senderType === "bot"
                          ? "rounded-br-md bg-violet-600 text-white shadow-md"
                          : "chat-bubble-outbound rounded-br-md"
                    )}
                  >
                    <p className="whitespace-pre-wrap">{m.body}</p>
                    <p className="chat-bubble-meta mt-1.5">
                      {formatTime(m.sentAt)} · {m.senderLabel}
                      {m.senderType === "bot" ? " (preview)" : ""}
                    </p>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        </div>

        <form
          className="shrink-0 border-t border-slate-200 bg-white p-3 md:p-4"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <div className="mx-auto max-w-3xl">
            <div className="mb-3 flex gap-2">
              <button
                type="button"
                onClick={() => setComposeAs("agent")}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold",
                  composeAs === "agent"
                    ? "bg-teal-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                )}
              >
                Como agente
              </button>
              <button
                type="button"
                onClick={() => setComposeAs("client")}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold",
                  composeAs === "client"
                    ? "bg-amber-500 text-amber-950"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                )}
              >
                Como cliente (simulado)
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  composeAs === "client"
                    ? "Simular mensaje del contacto…"
                    : "Escribir mensaje como agente…"
                }
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
              <button
                type="submit"
                className={cn(
                  "rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-md",
                  composeAs === "client"
                    ? "bg-amber-500 hover:bg-amber-600"
                    : "bg-teal-600 hover:bg-teal-700"
                )}
              >
                Enviar
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
