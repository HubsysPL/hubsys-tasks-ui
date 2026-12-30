interface Props {
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function InlineConfirm({
  message,
  confirmLabel = 'Potwierdź',
  cancelLabel = 'Anuluj',
  busy = false,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 flex-wrap text-xs">
      <span className="font-bold text-rose-800">{message}</span>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-50"
        >
          {busy ? 'Usuwanie...' : confirmLabel}
        </button>
      </div>
    </div>
  );
}
