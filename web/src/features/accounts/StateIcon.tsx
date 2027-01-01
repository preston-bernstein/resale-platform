import { CircleAlert, CircleCheck, CircleX, LoaderCircle } from 'lucide-react';
import type { AccountEvent } from './api';

const ICONS = {
  running: { Icon: LoaderCircle, tone: 'text-muted-foreground motion-safe:animate-spin' },
  needs_user: { Icon: CircleAlert, tone: 'text-warning motion-safe:animate-pop' },
  succeeded: { Icon: CircleCheck, tone: 'text-success motion-safe:animate-pop' },
  failed: { Icon: CircleX, tone: 'text-destructive motion-safe:animate-pop' },
} as const;

export function StateIcon({ state, size = 'size-4' }: { state: AccountEvent['state']; size?: string }) {
  const { Icon, tone } = ICONS[state];
  return <Icon aria-label={state.replace('_', ' ')} className={`${size} shrink-0 ${tone}`} />;
}
