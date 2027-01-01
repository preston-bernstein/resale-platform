import { Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '@/shared/ui/card';
import { formatCents } from '@/shared/lib/format';
import type { InventoryItem } from '@/shared/api/apiClient';

interface RecentInventoryProps {
  items: InventoryItem[];
  onSelect: (id: string) => void;
}

export function RecentInventory({ items, onSelect }: RecentInventoryProps) {
  return (
    <Card asChild arrange="stack-xs">
      <section>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-sm text-foreground">Recent Inventory</h2>
        <span className="text-xs text-faint-foreground">Tap item to add photos or cross-list</span>
      </div>
      <ul className="divide-y divide-muted">
        {items.slice(0, 10).map((it) => (
          <li key={it.id} className="py-2 flex items-center justify-between gap-2">
            <Link to={`/items/${it.id}`} onClick={() => onSelect(it.id)} className="flex-1 min-w-0">
              <div className="font-medium text-sm truncate">{it.title}</div>
              <div className="text-xs text-muted-foreground">
                {it.status} · {formatCents(it.listing_price_cents)}
              </div>
            </Link>
            <Link
              to={`/items/${it.id}`}
              onClick={() => onSelect(it.id)}
              className="inline-flex items-center gap-1 text-xs font-medium text-success-foreground"
            >
              <Upload className="w-3.5 h-3.5" /> Manage
            </Link>
          </li>
        ))}
      </ul>
    </section>
    </Card>
  );
}
