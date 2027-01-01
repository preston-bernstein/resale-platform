import { Search } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';

interface LookupPanelProps {
  code: string;
  onCodeChange: (code: string) => void;
  onLookup: () => void;
  disabled: boolean;
}

export function LookupPanel({ code, onCodeChange, onLookup, disabled }: LookupPanelProps) {
  return (
    <Card arrange="stack">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Catalog Autofill (ISBN or Discogs Release ID)
      </div>
      <div className="flex gap-2">
        <Input
          value={code}
          onChange={(e) => onCodeChange(e.target.value)}
          placeholder="9780143127550 or 249504"
          className="flex-1"
        />
        <Button variant="secondary" onClick={onLookup} disabled={disabled}>
          <Search className="w-4 h-4" /> Lookup
        </Button>
      </div>
    </Card>
  );
}
