import { Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatCents, type InventoryItem } from '../../api/apiClient';

interface RecentInventoryProps {
  items: InventoryItem[];
  onSelect: (id: string) => void;
}

export function RecentInventory({ items, onSelect }: RecentInventoryProps) {
  return (
    <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-sm text-slate-800">Recent Inventory</h2>
        <span className="text-xs text-slate-400">Tap item to add photos or cross-list</span>
      </div>
      <ul className="divide-y divide-slate-100">
        {items.slice(0, 10).map((it) => (
          <li key={it.id} className="py-2 flex items-center justify-between gap-2">
            <Link to={`/items/${it.id}`} onClick={() => onSelect(it.id)} className="flex-1 min-w-0">
              <div className="font-medium text-sm truncate">{it.title}</div>
              <div className="text-xs text-slate-500">
                {it.status} · {formatCents(it.listing_price_cents)}
              </div>
            </Link>
            <Link
              to={`/items/${it.id}`}
              onClick={() => onSelect(it.id)}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"
            >
              <Upload className="w-3.5 h-3.5" /> Manage
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
