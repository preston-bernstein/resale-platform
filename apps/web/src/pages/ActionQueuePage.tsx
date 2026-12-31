import { ConflictBanner } from '../queue/ConflictBanner';
import { QueueHeader } from '../queue/QueueHeader';
import { ActiveOffersSection, UrgentTasksSection } from '../queue/QueueSections';
import { StatCards } from '../queue/StatCards';
import { useActionQueue } from '../queue/useActionQueue';
import { LoadError } from '../ui/LoadError';
import { Alert } from '@/ui/alert';

export function ActionQueuePage() {
  const queue = useActionQueue();
  const conflicts = queue.counts?.openConflicts ?? 0;
  return (
    <div className="space-y-6">
      <QueueHeader onTestPush={() => queue.testPush.mutate()} pushPending={queue.testPush.isPending} />
      {queue.pushStatus && (
        <Alert variant="success">{queue.pushStatus}</Alert>
      )}
      <LoadError error={queue.loadError} />
      {conflicts > 0 && <ConflictBanner count={conflicts} />}
      <StatCards counts={queue.counts} isLoading={queue.isLoading} />
      <UrgentTasksSection tasks={queue.urgentTasks} />
      <ActiveOffersSection offers={queue.openOffers} />
    </div>
  );
}
