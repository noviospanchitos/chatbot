export function FormField({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="mb-4 block">
      <span className="mb-1.5 block text-sm font-medium text-zinc-800">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500";

export const selectClass = inputClass;

export const textareaClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500";

export function FormActions({
  onCancel,
  submitLabel,
  loading,
  danger,
}: {
  onCancel: () => void;
  submitLabel: string;
  loading?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="mt-6 flex justify-end gap-2 border-t border-zinc-100 pt-4">
      <button
        type="button"
        onClick={onCancel}
        className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
      >
        Cancelar
      </button>
      <button
        type="submit"
        disabled={loading}
        className={
          danger
            ? "rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            : "rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
        }
      >
        {loading ? "Guardando…" : submitLabel}
      </button>
    </div>
  );
}
