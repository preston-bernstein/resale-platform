import { LoadError } from '@/shared/components/LoadError';
import { actionLabel } from './labels';
import { StateIcon } from './StateIcon';
import { useAccountEvents } from './useAccountEvents';

export function ActivityList({ channel }: { channel: string }) {
  const { events, error } = useAccountEvents(channel);
  return (
    <div className="space-y-1 motion-safe:animate-enter">
      <LoadError error={error} />
      {!error && events.length === 0 && <p className="text-xs text-muted-foreground">Nothing yet.</p>}
      <ul className="max-h-64 space-y-1 overflow-y-auto">
        {events.map((event) => (
          <li key={event.id} className="flex items-start gap-2 text-xs">
            <StateIcon state={event.state} />
            <div className="min-w-0">
              <span className="font-medium">{actionLabel(event.action)}</span>
              <span className="text-muted-foreground"> · {new Date(event.at).toLocaleString()}</span>
              {event.title && <div>{event.title}</div>}
              {event.fix && <div className="text-muted-foreground">{event.fix}</div>}
              {event.message && <div className="text-muted-foreground break-words">{event.message}</div>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
