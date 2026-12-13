"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { FormActions, FormField, inputClass, selectClass } from "@/components/ui/FormField";
import { PageHeader, btnPrimary, btnSecondary, btnDanger } from "@/components/ui/PageHeader";

type UserRow = {
  id: number;
  nombre: string;
  email: string;
  telefono: string | null;
  estado: string;
  roles: Array<{ id: number; key: string; nombre: string }>;
};

type Role = { id: number; key: string; nombre: string };

const emptyForm = {
  nombre: "",
  email: "",
  telefono: "",
  password: "",
  estado: "ACTIVO",
  roleIds: [] as number[],
};

export default function UsersPage() {
  const qc = useQueryClient();
  const [modal, setModal] = useState<"create" | "edit" | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const res = await fetch("/api/admin/users");
      if (!res.ok) throw new Error("Error");
      return res.json() as Promise<{ data: UserRow[] }>;
    },
  });

  const { data: rolesData } = useQuery({
    queryKey: ["admin-roles"],
    queryFn: async () => {
      const res = await fetch("/api/admin/roles");
      return res.json() as Promise<{ data: Role[] }>;
    },
  });

  const saveMut = useMutation({
    mutationFn: async () => {
      const isEdit = modal === "edit" && editId;
      const url = isEdit ? `/api/admin/users/${editId}` : "/api/admin/users";
      const body: Record<string, unknown> = {
        nombre: form.nombre,
        email: form.email,
        telefono: form.telefono || null,
        estado: form.estado,
        roleIds: form.roleIds,
      };
      if (form.password) body.password = form.password;
      if (!isEdit && !form.password) throw new Error("La contraseña es obligatoria al crear");

      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      setModal(null);
      setForm(emptyForm);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Error"),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/admin/users/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-users"] }),
  });

  function openCreate() {
    setForm(emptyForm);
    setEditId(null);
    setError("");
    setModal("create");
  }

  async function openEdit(u: UserRow) {
    setError("");
    setEditId(u.id);
    const res = await fetch(`/api/admin/users/${u.id}`);
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Error");
      return;
    }
    setForm({
      nombre: json.data.nombre,
      email: json.data.email,
      telefono: json.data.telefono || "",
      password: "",
      estado: json.data.estado,
      roleIds: json.data.roleIds || [],
    });
    setModal("edit");
  }

  function toggleRole(roleId: number) {
    setForm((f) => ({
      ...f,
      roleIds: f.roleIds.includes(roleId)
        ? f.roleIds.filter((id) => id !== roleId)
        : [...f.roleIds, roleId],
    }));
  }

  return (
    <div className="p-4 md:p-8">
      <PageHeader
        title="Usuarios"
        description="Alta, baja y modificación de agentes y administradores."
        action={
          <button type="button" className={btnPrimary()} onClick={openCreate}>
            + Nuevo usuario
          </button>
        }
      />

      {isLoading && <p className="text-sm text-zinc-700">Cargando…</p>}

      <div className="overflow-x-auto rounded-lg border border-zinc-200">
        <table className="w-full min-w-[36rem] text-sm">
          <thead className="bg-zinc-100">
            <tr className="text-left">
              <th className="px-4 py-3 font-semibold text-zinc-900">Nombre</th>
              <th className="px-4 py-3 font-semibold text-zinc-900">Email</th>
              <th className="px-4 py-3 font-semibold text-zinc-900">Roles</th>
              <th className="px-4 py-3 font-semibold text-zinc-900">Estado</th>
              <th className="px-4 py-3 font-semibold text-zinc-900">Acciones</th>
            </tr>
          </thead>
          <tbody className="bg-white">
            {(data?.data || []).map((u) => (
              <tr key={u.id} className="border-t border-zinc-100">
                <td className="px-4 py-3 font-medium text-zinc-950">{u.nombre}</td>
                <td className="px-4 py-3 text-zinc-800">{u.email}</td>
                <td className="px-4 py-3 text-zinc-800">
                  {u.roles.map((r) => r.key).join(", ")}
                </td>
                <td className="px-4 py-3 text-zinc-800">{u.estado}</td>
                <td className="px-4 py-3">
                  <button type="button" className={btnSecondary("mr-2")} onClick={() => openEdit(u)}>
                    Editar
                  </button>
                  {u.estado !== "BAJA" && (
                    <button
                      type="button"
                      className={btnDanger()}
                      onClick={() => {
                        if (confirm("¿Dar de baja este usuario?")) deleteMut.mutate(u.id);
                      }}
                    >
                      Baja
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={modal !== null}
        onClose={() => setModal(null)}
        title={modal === "edit" ? "Editar usuario" : "Nuevo usuario"}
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
          <FormField label="Nombre">
            <input
              className={inputClass}
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Email">
            <input
              type="email"
              className={inputClass}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Teléfono">
            <input
              className={inputClass}
              value={form.telefono}
              onChange={(e) => setForm({ ...form, telefono: e.target.value })}
            />
          </FormField>
          <FormField
            label={modal === "edit" ? "Nueva contraseña (opcional)" : "Contraseña"}
          >
            <input
              type="password"
              className={inputClass}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required={modal === "create"}
              minLength={6}
            />
          </FormField>
          <FormField label="Estado">
            <select
              className={selectClass}
              value={form.estado}
              onChange={(e) => setForm({ ...form, estado: e.target.value })}
            >
              <option value="ACTIVO">ACTIVO</option>
              <option value="INACTIVO">INACTIVO</option>
              <option value="BAJA">BAJA</option>
            </select>
          </FormField>
          <FormField label="Roles">
            <div className="flex flex-wrap gap-2">
              {(rolesData?.data || []).map((r) => (
                <label
                  key={r.id}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-zinc-300 px-3 py-1.5 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={form.roleIds.includes(r.id)}
                    onChange={() => toggleRole(r.id)}
                  />
                  <span className="text-zinc-900">{r.nombre}</span>
                </label>
              ))}
            </div>
          </FormField>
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
