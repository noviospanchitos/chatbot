"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside
      className="flex w-56 shrink-0 flex-col border-r border-slate-800 p-4 min-h-screen text-slate-200"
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
                "rounded-md px-3 py-2 text-sm font-medium transition-colors",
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
