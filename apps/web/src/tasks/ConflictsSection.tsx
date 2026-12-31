import { ShieldAlert } from 'lucide-react';
import type { SaleConflict } from '../api/apiClient';

interface ConflictsSectionProps {
  conflicts: SaleConflict[];
  notes: Record<string, string>;
  onNoteChange: (id: string, note: string) => void;
  onResolve: (params: { id: string; note: string }) => void;
}

function resolutionNote(raw: string | undefined): string {
  const note = raw?.trim();
  if (note) return note;
  return 'Resolved by operator';
}

export function ConflictsSection({ conflicts, notes, onNoteChange, onResolve }: ConflictsSectionProps) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-bold uppercase tracking-wide text-rose-700 flex items-center gap-1.5">
        <ShieldAlert className="w-4 h-4" /> Open Double-Sale Conflicts
      </h2>
      {conflicts.map((c) => (
        <div key={c.id} className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-2.5">
          <div className="font-semibold text-rose-950">{c.item_title}</div>
          <div className="text-xs text-rose-800">
            Won on <strong>{c.winning_channel}</strong> · Conflicting order on{' '}
            <strong>{c.conflicting_channel}</strong> ({c.conflicting_order_ref ?? 'no ref'})
          </div>
          <div className="flex gap-2">
            <input
              value={notes[c.id] ?? ''}
              onChange={(e) => onNoteChange(c.id, e.target.value)}
              placeholder="Resolution note (e.g. Refunded buyer)"
              className="flex-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => onResolve({ id: c.id, note: resolutionNote(notes[c.id]) })}
              className="px-3.5 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-semibold"
            >
              Resolve
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
