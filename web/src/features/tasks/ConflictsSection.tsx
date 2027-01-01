import { ShieldAlert } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import type { SaleConflict } from '@/shared/api/apiClient';

interface ConflictsSectionProps {
  conflicts: SaleConflict[];
  notes: Record<string, string>;
  onNoteChange: (id: string, note: string) => void;
  onResolve: (params: { id: string; note: string }) => void;
}

export function ConflictsSection({ conflicts, notes, onNoteChange, onResolve }: ConflictsSectionProps) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-bold uppercase tracking-wide text-destructive flex items-center gap-1.5">
        <ShieldAlert className="w-4 h-4" /> Open Double-Sale Conflicts
      </h2>
      {conflicts.map((c) => (
        <Card key={c.id} tone="danger" arrange="stack-sm">
          <div className="font-semibold text-destructive-heading">{c.item_title}</div>
          <div className="text-xs text-destructive-strong">
            Won on <strong>{c.winning_channel}</strong> · Conflicting order on{' '}
            <strong>{c.conflicting_channel}</strong> ({c.conflicting_order_ref ?? 'no ref'})
          </div>
          <div className="flex gap-2">
            <Input
              size="sm"
              tone="danger"
              value={notes[c.id] ?? ''}
              onChange={(e) => onNoteChange(c.id, e.target.value)}
              placeholder="Resolution note (e.g. Refunded buyer)"
              className="flex-1"
            />
            <Button
              variant="destructive"
              size="sm"
              onClick={() => onResolve({ id: c.id, note: resolutionNote(notes[c.id]) })}
            >
              Resolve
            </Button>
          </div>
        </Card>
      ))}
    </section>
  );
}

function resolutionNote(raw: string | undefined): string {
  const note = raw?.trim();
  if (note) return note;
  return 'Resolved by operator';
}
