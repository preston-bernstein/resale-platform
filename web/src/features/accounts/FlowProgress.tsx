import { Button } from '@/shared/ui/button';
import type { AccountEvent } from './api';
import { StateIcon } from './StateIcon';

const HEADLINES = {
  running: 'Working on it. You can close this and check History later.',
  needs_user: 'Your turn',
  succeeded: 'Connected',
  failed: 'That did not work',
} as const;

export function FlowProgress({ latest, onRetry }: { latest: AccountEvent | undefined; onRetry: () => void }) {
  const state = latest?.state ?? 'running';
  return (
    <div key={state} role="status" className="flex flex-col items-center gap-2 py-4 text-center motion-safe:animate-enter">
      <StateIcon state={state} size="size-10" />
      <p className="font-medium">{latest?.title ?? HEADLINES[state]}</p>
      {latest && <Advice latest={latest} />}
      {(state === 'failed' || state === 'needs_user') && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

function Advice({ latest }: { latest: AccountEvent }) {
  return (
    <>
      {latest.fix && <p className="text-muted-foreground">{latest.fix}</p>}
      {latest.message && <p className="text-xs text-muted-foreground break-words">{latest.message}</p>}
    </>
  );
}
