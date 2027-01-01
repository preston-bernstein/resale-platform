import { KeyRound } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import type { Tier1Context } from './tier1Context';
import { usePatConnection } from './usePatConnection';

export function PatForm(ctx: Tier1Context) {
  const { channel } = ctx;
  const pat = usePatConnection(ctx);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Input
          size="sm"
          type="password"
          value={pat.token}
          onChange={(e) => pat.setToken(e.target.value)}
          placeholder={`Paste ${channel.displayName} Personal Access Token`}
          className="flex-1 min-w-45"
        />
        <Button size="sm" onClick={() => pat.save.mutate()} disabled={!pat.token.trim() || pat.save.isPending}>
          <KeyRound className="w-3.5 h-3.5" />
          {pat.save.isPending ? 'Saving...' : 'Save Token'}
        </Button>
      </div>
      {channel.id === 'discogs' && (
        <Input
          size="xs"
          value={pat.userAgent}
          onChange={(e) => pat.setUserAgent(e.target.value)}
          placeholder="Optional User-Agent (e.g. MyShop/1.0 +https://...)"
        />
      )}
    </div>
  );
}
