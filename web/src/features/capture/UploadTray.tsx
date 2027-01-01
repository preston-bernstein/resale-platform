import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import type { Upload } from './useUploadQueue';

export function UploadTray({ uploads, onRetry }: { uploads: Upload[]; onRetry: (u: Upload) => void }) {
  if (uploads.length === 0) return null;
  const done = uploads.filter((u) => u.status === 'Uploaded').length;
  return (
    <Card arrange="stack-xs">
      <h2 className="font-semibold text-sm">
        {done} of {uploads.length} photos uploaded
      </h2>
      <ul className="divide-y divide-muted text-sm">
        {uploads.map((u) => (
          <li key={u.key} className="py-1.5 flex items-center justify-between gap-2">
            <span className="truncate">{u.file.name}</span>
            <span className={u.status === 'Failed' ? 'text-destructive' : 'text-muted-foreground'}>
              {u.status}
            </span>
            {u.status === 'Failed' && (
              <>
                <span className="text-destructive">{u.error}</span>
                <Button variant="outline" size="xs" onClick={() => onRetry(u)}>
                  Retry {u.file.name}
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
