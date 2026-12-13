"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { readApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { ConversationTagEditor } from "@/components/conversations/ConversationTagEditor";
import { exportConversationTxt } from "@/lib/messages/export-conversation-txt";

type Message = {
  id: string;
  direction: string;
  senderType: string;
  body: string | null;
  sentAt: string;
  senderUser?: { nombre: string } | null;
};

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

export default function ConversationDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const qc = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  // En celular, botones y etiquetas quedan plegados para dejar lugar al chat
  const [showTools, setShowTools] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: convData } = useQuery({
    queryKey: ["conversation", id],
    queryFn: async () => {
      const res = await fetch(`/api/conversations/${id}`);
      if (!res.ok) throw new Error("Error");
      return res.json();
    },
  });

  const { data: msgData, refetch: refetchMsgs } = useQuery({
    queryKey: ["messages", id],
    queryFn: async () => {
      const res = await fetch(`/api/conversations/${id}/messages?limit=100`);
      if (!res.ok) throw new Error("Error");
      return res.json() as Promise<{ data: Message[] }>;
    },
    refetchInterval: 4000,
  });

  const { data: usersData } = useQuery({
    queryKey: ["users"],
    queryFn: async () => {
      const res = await fetch("/api/admin/users");
      if (!res.ok) return { data: [] };
      return res.json() as Promise<{ data: Array<{ id: number; nombre: string }> }>;
    },
  });

  const sendMut = useMutation({
    mutationFn: async (body: string) => {
      setSendError(null);
      const res = await fetch(`/api/conversations/${id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: body }),
      });
      if (!res.ok) throw new Error(await readApiError(res, "No se pudo enviar el mensaje"));
      return res.json();
    },
    onSuccess: () => {
      setText("");
      setSendError(null);
      refetchMsgs();
      qc.invalidateQueries({ queryKey: ["conversation", id] });
    },
    onError: (e) => {
      setSendError(e instanceof Error ? e.message : "Error al enviar");
    },
  });

  const assignMut = useMutation({
    mutationFn: async (userId: number | null) => {
      setActionError(null);
      const res = await fetch(`/api/conversations/${id}/assign`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, handedOff: userId ? true : false }),
      });
      if (!res.ok) throw new Error(await readApiError(res, "No se pudo asignar"));
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["conversation", id] }),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Error al asignar"),
  });

  const agentMut = useMutation({
    mutationFn: async (agentStatus: "ON" | "OFF") => {
      setActionError(null);
      const res = await fetch(`/api/conversations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentStatus }),
      });
      if (!res.ok) throw new Error(await readApiError(res, "No se pudo cambiar el agente IA"));
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["conversation", id] }),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Error al cambiar agente IA"),
  });

  const autoTagMut = useMutation({
    mutationFn: async () => {
      setActionError(null);
      const res = await fetch(`/api/conversations/${id}/auto-tag`, { method: "POST" });
      if (!res.ok) throw new Error(await readApiError(res, "No se pudo auto-etiquetar"));
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["conversation", id] });
      qc.invalidateQueries({ queryKey: ["conversation-tags", id] });
      const cached = qc.getQueryData<{ conversation?: { persona?: { id?: number } } }>([
        "conversation",
        id,
      ]);
      const pid = cached?.conversation?.persona?.id;
      if (pid) qc.invalidateQueries({ queryKey: ["persona-tags", pid] });
    },
    onError: (e) => setActionError(e instanceof Error ? e.message : "Error al auto-etiquetar"),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgData?.data?.length]);

  const conv = convData?.conversation;
  const messages = msgData?.data || [];
  const agentOn = conv?.agentStatus === "ON";
  const botActivo = conv?.bot?.activo !== false;

  const tagLabels = ((convData?.tags as Array<{ tag: { nombre: string; category?: { nombre: string } } }>) || []).map(
    (a) => (a.tag.category?.nombre ? `${a.tag.category.nombre}: ${a.tag.nombre}` : a.tag.nombre)
  );

  function handleExportTxt() {
    exportConversationTxt(
      {
        contactName: conv?.persona?.nombre || conv?.persona?.telefono || "Conversación",
        phone: conv?.persona?.telefono,
        channel: conv?.channel?.nombre,
        bot: conv?.bot?.nombre,
        conversationId: id,
        tags: tagLabels,
      },
      messages
    );
  }

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col bg-white md:h-screen">
      <header className="max-h-[60%] shrink-0 overflow-y-auto border-b border-slate-200 bg-white px-4 py-3 shadow-sm md:max-h-none md:overflow-visible md:px-6 md:py-4">
        <Link
          href="/admin/inbox"
          className="text-sm font-semibold text-teal-700 hover:text-teal-900"
        >
          ← Inbox
        </Link>
        <h1 className="mt-1 text-xl font-bold text-slate-900">
          {conv?.persona?.nombre || conv?.persona?.telefono || "Conversación"}
        </h1>
        {conv?.persona?.nombre && conv?.persona?.telefono && (
          <p className="text-sm text-slate-500">{conv.persona.telefono}</p>
        )}

        <button
          type="button"
          onClick={() => setShowTools((v) => !v)}
          aria-expanded={showTools}
          className="mt-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 md:hidden"
        >
          {showTools ? "Ocultar opciones ▴" : "Opciones ▾"}
        </button>

        <div className={cn(showTools ? "block" : "hidden", "md:block")}>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="badge badge-channel">{conv?.channel?.nombre}</span>
          <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-semibold text-violet-800">
            {conv?.bot?.nombre}
          </span>
          <button
            type="button"
            disabled={agentMut.isPending || (!botActivo && !agentOn)}
            title={
              !botActivo
                ? "El bot está desactivado en Configuración → Bots"
                : agentOn
                  ? "Desactivar respuestas automáticas del bot"
                  : "Activar respuestas automáticas del bot"
            }
            onClick={() => agentMut.mutate(agentOn ? "OFF" : "ON")}
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors",
              agentOn
                ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200",
              !botActivo && "cursor-not-allowed opacity-60",
              agentMut.isPending && "opacity-50"
            )}
          >
            Agente IA {agentOn ? "ON" : "OFF"}
          </button>
          {conv?.handedOff && (
            <span
              className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900"
              title="Derivada a humano: el seguimiento automático está pausado si tenés esa opción activa"
            >
              Derivada
            </span>
          )}

          <select
            className="ml-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 shadow-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            value={conv?.assignedUserId ?? ""}
            onChange={(e) => {
              const v = e.target.value;
              assignMut.mutate(v ? parseInt(v, 10) : null);
            }}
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
            onClick={handleExportTxt}
            disabled={messages.length === 0}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
          >
            Exportar TXT
          </button>
        </div>

        <ConversationTagEditor
          conversationId={id}
          personaId={conv?.persona?.id}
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
                    inbound ? "chat-bubble-inbound rounded-bl-md" : "chat-bubble-outbound rounded-br-md"
                  )}
                >
                  <p className="whitespace-pre-wrap">{m.body}</p>
                  <p className="chat-bubble-meta mt-1.5">
                    {formatTime(m.sentAt)}
                    {" · "}
                    {inbound ? "Cliente" : m.senderUser?.nombre || "Agente"}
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
          if (text.trim()) sendMut.mutate(text.trim());
        }}
      >
        <div className="mx-auto max-w-3xl">
          {sendError && (
            <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
              {sendError}
            </p>
          )}
          <div className="flex gap-2">
            <input
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (sendError) setSendError(null);
              }}
              placeholder="Escribir mensaje…"
              className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
            <button
              type="submit"
              disabled={sendMut.isPending}
              className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-teal-700 disabled:opacity-50"
            >
              {sendMut.isPending ? "…" : "Enviar"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
