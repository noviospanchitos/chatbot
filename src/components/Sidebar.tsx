"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const links: Array<{ href: string; label: string; highlight?: boolean }> = [
  { href: "/admin/inbox", label: "Inbox" },
  { href: "/admin/lead-groups", label: "Grupos de leads" },
  { href: "/admin/preview", label: "Preview", highlight: true },
  { href: "/admin/users", label: "Usuarios" },
  { href: "/admin/config/channels", label: "Canales" },
  { href: "/admin/config/bots", label: "Bots" },
  { href: "/admin/config/follow-ups", label: "Seguimiento 24h" },
  { href: "/admin/config/tags", label: "Etiquetas" },
];

/** Alto de la barra superior en celular; las pantallas de chat lo descuentan de su altura. */
export const MOBILE_TOPBAR_CLASS = "h-14";

export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Al navegar, el menú del celular se cierra solo
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <>
      {/* Celular: barra superior con botón de menú */}
      <div
        className={cn(
          "sticky top-0 z-30 flex shrink-0 items-center justify-between border-b border-slate-800 px-4 text-white md:hidden",
          MOBILE_TOPBAR_CLASS
        )}
        style={{ background: "var(--sidebar-bg)" }}
      >
        <span className="text-base font-bold tracking-tight">Chat Genérico</span>
        <button
          type="button"
          aria-label={open ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="rounded-md px-3 py-2 text-xl leading-none text-slate-200 hover:bg-slate-800"
        >
          {open ? "✕" : "☰"}
        </button>
      </div>

      {/* Celular: fondo oscuro detrás del menú abierto */}
      {open && (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800 p-4 text-slate-200 transition-transform duration-200",
          open ? "translate-x-0" : "-translate-x-full",
          "md:sticky md:top-0 md:z-auto md:h-screen md:w-56 md:shrink-0 md:translate-x-0"
        )}
        style={{ background: "var(--sidebar-bg)" }}
      >
        <div className="mb-6 text-lg font-bold tracking-tight text-white">
          Chat Genérico
        </div>
        <nav className="flex flex-col gap-1">
          {links.map((l) => {
            const active =
              pathname === l.href || pathname.startsWith(l.href + "/");
            const preview = "highlight" in l && l.highlight;
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "rounded-md px-3 py-2.5 text-sm font-medium transition-colors md:py-2",
                  active && preview && "bg-amber-500 text-amber-950 shadow-sm",
                  active && !preview && "bg-teal-600 text-white shadow-sm",
                  !active && preview && "text-amber-200 hover:bg-amber-900/40 hover:text-amber-100",
                  !active && !preview && "text-slate-300 hover:bg-slate-800 hover:text-white"
                )}
              >
                {l.label}
                {preview && !active && (
                  <span className="ml-1 text-[10px] opacity-70">sim</span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto pt-8">
          <LogoutButton />
        </div>
      </aside>
    </>
  );
}

function LogoutButton() {
  return (
    <button
      type="button"
      className="text-sm font-medium text-zinc-400 hover:text-white"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/login";
      }}
    >
      Cerrar sesión
    </button>
  );
}
