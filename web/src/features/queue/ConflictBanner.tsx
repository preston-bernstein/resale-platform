import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';

export function ConflictBanner({ count }: { count: number }) {
  return (
    <Link
      to="/tasks"
      className="flex items-center justify-between rounded-xl bg-destructive-emphasis text-primary-foreground px-4 py-3.5 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <ShieldAlert className="w-5 h-5 shrink-0" />
        <div>
          <div className="font-semibold">{count} Double-Sale Conflict(s) Require Immediate Attention</div>
          <div className="text-xs text-destructive-soft">Tap to inspect and resolve now</div>
        </div>
      </div>
      <span className="text-xs font-semibold uppercase tracking-wide">Resolve →</span>
    </Link>
  );
}
