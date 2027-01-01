import { ActiveOffersSection, ConflictBanner, QueueHeader, StatCards, UrgentTasksSection, useActionQueue } from '@/features/queue';
import { LoadError } from '@/shared/components/LoadError';
import { Alert } from '@/shared/ui/alert';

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
