import { Search } from 'lucide-react';

interface LookupPanelProps {
  code: string;
  onCodeChange: (code: string) => void;
  onLookup: () => void;
  disabled: boolean;
}

export function LookupPanel({ code, onCodeChange, onLookup, disabled }: LookupPanelProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Catalog Autofill (ISBN or Discogs Release ID)
      </div>
      <div className="flex gap-2">
        <input
          value={code}
          onChange={(e) => onCodeChange(e.target.value)}
          placeholder="9780143127550 or 249504"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={onLookup}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 text-slate-800 text-sm font-medium hover:bg-slate-200 disabled:opacity-50"
        >
          <Search className="w-4 h-4" /> Lookup
        </button>
      </div>
    </div>
  );
}
