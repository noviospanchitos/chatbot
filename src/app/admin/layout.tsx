import { Sidebar } from "@/components/Sidebar";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="flex min-h-screen flex-col text-slate-900 md:flex-row"
      style={{ background: "var(--background)" }}
    >
      <Sidebar />
      <main className="admin-main min-w-0 flex-1 overflow-auto bg-white text-slate-900 shadow-sm">
        {children}
      </main>
    </div>
  );
}
