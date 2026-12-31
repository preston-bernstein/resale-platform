import { ConflictsSection } from '../tasks/ConflictsSection';
import { ReservationsSection } from '../tasks/ReservationsSection';
import { TaskCard } from '../tasks/TaskCard';
import { useTasksAndHolds } from '../tasks/useTasksAndHolds';
import { LoadError } from '../ui/LoadError';
import { PageHeader } from '../ui/PageHeader';
import { Alert } from '@/ui/alert';
import { Card } from '@/ui/card';

export function TasksAndHoldsPage() {
  const page = useTasksAndHolds();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks, Holds & Conflicts"
        description="Tier-2 Copy Kits, urgent manual delists, 1-of-1 local pickup holds, and double-sale conflicts."
      />
      <LoadError error={page.loadError} />
      {page.toast && (
        <Alert>{page.toast}</Alert>
      )}
      {page.conflicts.length > 0 && (
        <ConflictsSection
          conflicts={page.conflicts}
          notes={page.notes.values}
          onNoteChange={page.notes.setValue}
          onResolve={page.resolveConflict}
        />
      )}
      <ManualTasks page={page} />
      <ReservationsSection
        reservations={page.reservations}
        onRelease={page.releaseReservation}
        releasing={page.releasing}
      />
    </div>
  );
}

function ManualTasks({ page }: { page: ReturnType<typeof useTasksAndHolds> }) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-foreground">Manual Tasks & Tier-2 Copy Kits</h2>
      {page.tasks.length === 0 ? (
        <Card tone="empty" padding="lg">
          No open manual tasks.
        </Card>
      ) : (
        page.tasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            urlValue={page.urls.values[task.id] ?? ''}
            onUrlChange={(value) => page.urls.setValue(task.id, value)}
            onCopy={(label, value) => void page.copyText(label, value)}
            onComplete={page.completeTask}
            completing={page.completing}
          />
        ))
      )}
    </section>
  );
}
