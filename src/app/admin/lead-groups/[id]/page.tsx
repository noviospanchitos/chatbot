"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { FormField, inputClass, selectClass } from "@/components/ui/FormField";
import { PageHeader, btnPrimary, btnSecondary } from "@/components/ui/PageHeader";

type Group = {
  id: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  defaultBot: { id: number; nombre: string; slug: string } | null;
  _count: { members: number };
};

type Member = {
  id: number;
  personaId: number;
  createdAt: string;
  persona: {
    id: number;
    telefono: string | null;
    nombre: string | null;
    email: string | null;
    estado: string;
  };
};

type Persona = {
  id: number;
  telefono: string | null;
  nombre: string | null;
};

type Bot = { id: number; nombre: string; slug: string };

type MembersResponse = {
  total: number;
  page: number;
  limit: number;
  data: Member[];
};

const PAGE_SIZE = 25;

export default function LeadGroupDetailPage() {
  const params = useParams();
  const groupId = parseInt(String(params.id), 10);
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [botModal, setBotModal] = useState(false);
  const [selectedBotId, setSelectedBotId] = useState("");
  const [assignResult, setAssignResult] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);

  const { data: groupData, isLoading: loadingGroup } = useQuery({
    queryKey: ["lead-group", groupId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/lead-groups/${groupId}`);
      return res.json() as Promise<{ data: Group }>;
    },
    enabled: !Number.isNaN(groupId),
  });

  const { data: membersData, isLoading: loadingMembers } = useQuery({
    queryKey: ["lead-group-members", groupId, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        page: String(page),
      });
      const res = await fetch(`/api/admin/lead-groups/${groupId}/members?${params}`);
      return res.json() as Promise<MembersResponse>;
    },
    enabled: !Number.isNaN(groupId),
  });

  const { data: searchData } = useQuery({
    queryKey: ["personas-search", search, groupId],
    queryFn: async () => {
      const params = new URLSearchParams({
        q: search,
        limit: "10",
        excludeLeadGroupId: String(groupId),
      });
      const res = await fetch(`/api/personas?${params}`);
      return res.json() as Promise<{ data: Persona[] }>;
    },
    enabled: search.trim().length >= 2 && !Number.isNaN(groupId),
  });

  const { data: botsData } = useQuery({
    queryKey: ["bots", "all"],
    queryFn: async () => {
      const res = await fetch("/api/bots?all=1");
      return res.json() as Promise<{ data: Bot[] }>;
    },
  });

  const addMemberMut = useMutation({
    mutationFn: async (personaId: number) => {
      const res = await fetch(`/api/admin/lead-groups/${groupId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personaId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lead-group-members", groupId] });
      qc.invalidateQueries({ queryKey: ["lead-group", groupId] });
      qc.invalidateQueries({ queryKey: ["lead-groups"] });
      setSearch("");
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Error"),
  });

  const removeMemberMut = useMutation({
    mutationFn: async (personaId: number) => {
      const res = await fetch(
        `/api/admin/lead-groups/${groupId}/members?personaId=${personaId}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lead-group-members", groupId] });
      qc.invalidateQueries({ queryKey: ["lead-group", groupId] });
      qc.invalidateQueries({ queryKey: ["lead-groups"] });
    },
  });

  const assignBotMut = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/lead-groups/${groupId}/assign-bot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botId: parseInt(selectedBotId, 10) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
      return json as { updatedConversations: number };
    },
    onSuccess: (json) => {
      setAssignResult(
        `Bot asignado. ${json.updatedConversations} conversación(es) abierta(s) actualizada(s).`
      );
      setBotModal(false);
      qc.invalidateQueries({ queryKey: ["lead-group", groupId] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Error"),
  });

  const group = groupData?.data;
  const members = membersData?.data || [];
  const membersTotal = membersData?.total ?? group?._count.members ?? 0;

  useEffect(() => {
    if (membersData && membersData.data.length === 0 && page > 1 && membersTotal > 0) {
      setPage((p) => p - 1);
    }
  }, [membersData, page, membersTotal]);

  if (loadingGroup) {
    return <div className="p-4 text-sm text-zinc-700 md:p-8">Cargando grupo…</div>;
  }

  if (!group) {
    return (
      <div className="p-4 md:p-8">
        <p className="text-sm text-red-600">Grupo no encontrado.</p>
        <Link href="/admin/lead-groups" className="mt-4 inline-block text-teal-700 hover:underline">
          Volver
        </Link>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8">
      <Link href="/admin/lead-groups" className="text-sm text-teal-700 hover:underline">
        ← Grupos de leads
      </Link>

      <PageHeader
        title={group.nombre}
        description={group.descripcion || `${membersTotal} miembros`}
        action={
          <button
            type="button"
            className={btnPrimary()}
            onClick={() => {
              setSelectedBotId(group.defaultBot ? String(group.defaultBot.id) : "");
              setAssignResult(null);
              setError("");
              setBotModal(true);
            }}
          >
            Asignar bot
          </button>
        }
      />

      {group.defaultBot && (
        <p className="mb-4 text-sm text-zinc-600">
          Bot por defecto: <strong>{group.defaultBot.nombre}</strong>
        </p>
      )}

      {assignResult && (
        <p className="mb-4 rounded-md bg-teal-50 px-3 py-2 text-sm text-teal-800">{assignResult}</p>
      )}
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <section className="mb-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-600">
          Agregar miembro
        </h2>
        <input
          className={inputClass}
          placeholder="Buscar por nombre o teléfono (mín. 2 caracteres)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search.trim().length >= 2 && (
          <ul className="mt-2 rounded-lg border border-zinc-200 bg-white">
            {(searchData?.data || []).map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between border-b border-zinc-100 px-3 py-2 last:border-0"
                >
                  <span className="text-sm text-zinc-800">
                    {p.nombre || "Sin nombre"} · {p.telefono || "Sin teléfono"}
                  </span>
                  <button
                    type="button"
                    className={btnSecondary()}
                    onClick={() => addMemberMut.mutate(p.id)}
                    disabled={addMemberMut.isPending}
                  >
                    Agregar
                  </button>
                </li>
              ))}
            {(searchData?.data || []).length === 0 && (
              <li className="px-3 py-2 text-sm text-zinc-500">Sin resultados o ya en el grupo</li>
            )}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-600">
          Miembros ({membersTotal})
        </h2>
        {loadingMembers && <p className="text-sm text-zinc-700">Cargando miembros…</p>}
        <div className="overflow-x-auto rounded-lg border border-zinc-200">
          <table className="min-w-full text-sm">
            <thead className="bg-zinc-50 text-left text-zinc-600">
              <tr>
                <th className="px-4 py-2 font-medium">Teléfono</th>
                <th className="px-4 py-2 font-medium">Nombre</th>
                <th className="px-4 py-2 font-medium">Alta en grupo</th>
                <th className="px-4 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-t border-zinc-100">
                  <td className="px-4 py-2 font-mono text-zinc-900">
                    {m.persona.telefono || "—"}
                  </td>
                  <td className="px-4 py-2 text-zinc-900">{m.persona.nombre || "—"}</td>
                  <td className="px-4 py-2 text-zinc-600">
                    {new Date(m.createdAt).toLocaleDateString("es-AR")}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      type="button"
                      className="text-sm text-red-700 hover:underline"
                      onClick={() => {
                        if (confirm("¿Quitar del grupo?")) removeMemberMut.mutate(m.personaId);
                      }}
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              ))}
              {members.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                    No hay miembros en este grupo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          limit={PAGE_SIZE}
          total={membersTotal}
          onPageChange={setPage}
        />
      </section>

      <Modal open={botModal} onClose={() => setBotModal(false)} title="Asignar bot al grupo">
        <p className="mb-4 text-sm text-zinc-600">
          Se actualizará el bot en todas las conversaciones abiertas de los miembros del grupo.
        </p>
        <FormField label="Bot">
          <select
            className={selectClass}
            value={selectedBotId}
            onChange={(e) => setSelectedBotId(e.target.value)}
          >
            <option value="">Seleccionar…</option>
            {(botsData?.data || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.nombre} ({b.slug})
              </option>
            ))}
          </select>
        </FormField>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={btnSecondary()} onClick={() => setBotModal(false)}>
            Cancelar
          </button>
          <button
            type="button"
            className={btnPrimary()}
            disabled={!selectedBotId || assignBotMut.isPending}
            onClick={() => assignBotMut.mutate()}
          >
            {assignBotMut.isPending ? "Asignando…" : "Asignar"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
