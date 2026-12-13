"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Pagination } from "@/components/ui/Pagination";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 25;

type ConvRow = {
  id: number;
  lastMessageText: string | null;
  lastMessageAt: string | null;
  status: string;
  persona: { id: number; nombre: string | null; telefono: string | null };
  channel: { nombre: string };
  bot: { nombre: string };
  assignedUser: { id: number; nombre: string } | null;
  pendientes: string[];
};

type ConversationsResponse = {
  total: number;
  page: number;
  limit: number;
  data: ConvRow[];
};

export default function InboxPage() {
  const [assigned, setAssigned] = useState<string>("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [assigned]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["conversations", assigned, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        page: String(page),
      });
      if (assigned === "me") params.set("assigned", "me");
      else if (assigned === "unassigned") params.set("assigned", "unassigned");
      else if (assigned === "pending") params.set("pending", "1");
      const res = await fetch(`/api/conversations?${params}`);
      if (!res.ok) throw new Error("Error al cargar");
      return res.json() as Promise<ConversationsResponse>;
    },
    refetchInterval: 5000,
  });

  const total = data?.total ?? 0;

  useEffect(() => {
    if (data && data.data.length === 0 && page > 1 && total > 0) {
      setPage((p) => p - 1);
    }
  }, [data, page, total]);

  const tabs = [
    { key: "all", label: "Todas" },
    { key: "unassigned", label: "Sin asignar" },
    { key: "me", label: "Mías" },
    { key: "pending", label: "Pendientes equipo" },
  ];

  return (
    <div className="p-4 md:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950">Inbox</h1>
          <p className="mt-1 text-sm text-zinc-600">Conversaciones de WhatsApp</p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
        >
          Actualizar
        </button>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setAssigned(t.key)}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-medium",
              assigned === t.key
                ? "bg-teal-600 text-white shadow-sm"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-sm font-medium text-zinc-700">Cargando…</p>}

      <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
        {(data?.data || []).map((c) => (
          <li key={c.id}>
            <Link
              href={`/admin/conversations/${c.id}`}
              className="flex items-start gap-3 px-3 py-3 hover:bg-zinc-50 sm:gap-4 sm:px-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold text-zinc-950">
                    {c.persona.nombre || c.persona.telefono || "Sin nombre"}
                  </span>
                  <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700">
                    {c.channel.nombre}
                  </span>
                  {c.pendientes.map((p) => (
                    <span
                      key={p}
                      className="rounded bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-900"
                    >
                      Pendiente: {p}
                    </span>
                  ))}
                </div>
                <p className="truncate text-sm text-zinc-700">
                  {c.lastMessageText || "Sin mensajes"}
                </p>
              </div>
              <div className="shrink-0 text-right text-xs">
                {c.assignedUser ? (
                  <span className="rounded-md bg-blue-100 px-2 py-1 font-medium text-blue-900">
                    {c.assignedUser.nombre}
                  </span>
                ) : (
                  <span className="font-medium text-amber-700">Sin asignar</span>
                )}
                <div className="mt-1 font-medium text-zinc-600">{c.bot.nombre}</div>
              </div>
            </Link>
          </li>
        ))}
        {!isLoading && (data?.data?.length ?? 0) === 0 && (
          <li className="px-4 py-8 text-center text-sm font-medium text-zinc-600">
            No hay conversaciones
          </li>
        )}
      </ul>

      <Pagination
        page={page}
        limit={PAGE_SIZE}
        total={total}
        onPageChange={setPage}
      />
    </div>
  );
}
