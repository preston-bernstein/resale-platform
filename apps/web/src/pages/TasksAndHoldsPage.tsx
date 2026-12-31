import { ConflictsSection } from '../tasks/ConflictsSection';
import { ReservationsSection } from '../tasks/ReservationsSection';
import { TaskCard } from '../tasks/TaskCard';
import { useTasksAndHolds } from '../tasks/useTasksAndHolds';

export function TasksAndHoldsPage() {
  const page = useTasksAndHolds();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Tasks, Holds & Conflicts</h1>
        <p className="text-sm text-slate-600">
          Tier-2 Copy Kits, urgent manual delists, 1-of-1 local pickup holds, and double-sale conflicts.
        </p>
      </div>
      {page.toast && (
        <div className="rounded-lg bg-slate-900 text-white px-4 py-2.5 text-sm">{page.toast}</div>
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
      <h2 className="text-sm font-semibold text-slate-800">Manual Tasks & Tier-2 Copy Kits</h2>
      {page.tasks.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-sm text-slate-500">
          No open manual tasks.
        </div>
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
