import { KeyRound } from 'lucide-react';
import { usePatConnection } from './usePatConnection';
import type { Tier1Context } from './tier1Context';

export function PatForm(ctx: Tier1Context) {
  const { channel } = ctx;
  const pat = usePatConnection(ctx);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <input
          type="password"
          value={pat.token}
          onChange={(e) => pat.setToken(e.target.value)}
          placeholder={`Paste ${channel.displayName} Personal Access Token`}
          className="flex-1 min-w-[180px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
        />
        <button
          type="button"
          onClick={() => pat.save.mutate()}
          disabled={!pat.token.trim() || pat.save.isPending}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
        >
          <KeyRound className="w-3.5 h-3.5" />
          {pat.save.isPending ? 'Saving...' : 'Save Token'}
        </button>
      </div>
      {channel.id === 'discogs' && (
        <input
          type="text"
          value={pat.userAgent}
          onChange={(e) => pat.setUserAgent(e.target.value)}
          placeholder="Optional User-Agent (e.g. MyShop/1.0 +https://...)"
          className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
        />
      )}
    </div>
  );
}
