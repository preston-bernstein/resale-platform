import { ConflictBanner } from '../queue/ConflictBanner';
import { QueueHeader } from '../queue/QueueHeader';
import { ActiveOffersSection, UrgentTasksSection } from '../queue/QueueSections';
import { StatCards } from '../queue/StatCards';
import { useActionQueue } from '../queue/useActionQueue';

export function ActionQueuePage() {
  const queue = useActionQueue();
  const conflicts = queue.counts?.openConflicts ?? 0;
  return (
    <div className="space-y-6">
      <QueueHeader onTestPush={() => queue.testPush.mutate()} pushPending={queue.testPush.isPending} />
      {queue.pushStatus && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-900">
          {queue.pushStatus}
        </div>
      )}
      {conflicts > 0 && <ConflictBanner count={conflicts} />}
      <StatCards counts={queue.counts} isLoading={queue.isLoading} />
      <UrgentTasksSection tasks={queue.urgentTasks} />
      <ActiveOffersSection offers={queue.openOffers} />
    </div>
  );
}
