import { Check, Copy, ExternalLink } from 'lucide-react';
import type { ManualTask } from '../api/apiClient';

export interface TaskCardProps {
  task: ManualTask;
  urlValue: string;
  onUrlChange: (value: string) => void;
  onCopy: (label: string, value: string) => void;
  onComplete: (params: { taskId: string; url?: string | undefined }) => void;
  completing: boolean;
}

const COPY_BUTTON_CLASS =
  'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-xs font-medium hover:bg-slate-200';

export function TaskCard(props: TaskCardProps) {
  const { task } = props;
  const kitPrice = snapshotText(task.payload_snapshot, 'askPriceUsd');
  const isPublish = task.task_type === 'publish';
  return (
    <article
      className={`rounded-xl border p-4 space-y-3 ${
        task.urgency === 'urgent' ? 'bg-rose-50/70 border-rose-300' : 'bg-white border-slate-200'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-sm">{task.item_title}</div>
          <div className="text-xs text-slate-600">
            <span className="uppercase font-semibold">{task.task_type}</span> on{' '}
            <strong>{task.channel}</strong>
            {kitPrice && <span> · {kitPrice}</span>}
          </div>
        </div>
        {task.external_url && (
          <a
            href={task.external_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
          >
            Open Listing <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
      {isPublish && <CopyKitButtons task={task} kitPrice={kitPrice} onCopy={props.onCopy} />}
      <TaskCompletion {...props} isPublish={isPublish} />
    </article>
  );
}

function CopyKitButtons(props: {
  task: ManualTask;
  kitPrice: string | null;
  onCopy: (label: string, value: string) => void;
}) {
  const { task, kitPrice, onCopy } = props;
  const snap = task.payload_snapshot;
  const kitTitle = snapshotText(snap, 'title') ?? task.item_title;
  const kitDesc = snapshotText(snap, 'description');
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => onCopy('title', kitTitle)} className={COPY_BUTTON_CLASS}>
        <Copy className="w-3.5 h-3.5" /> Copy Title
      </button>
      {kitDesc && (
        <button type="button" onClick={() => onCopy('description', kitDesc)} className={COPY_BUTTON_CLASS}>
          <Copy className="w-3.5 h-3.5" /> Copy Description
        </button>
      )}
      {kitPrice && (
        <button type="button" onClick={() => onCopy('price', kitPrice)} className={COPY_BUTTON_CLASS}>
          <Copy className="w-3.5 h-3.5" /> Copy {kitPrice}
        </button>
      )}
    </div>
  );
}

function TaskCompletion(props: TaskCardProps & { isPublish: boolean }) {
  const { task } = props;
  return (
    <div className="flex flex-wrap gap-2">
      {props.isPublish && (
        <input
          value={props.urlValue}
          onChange={(e) => props.onUrlChange(e.target.value)}
          placeholder="Paste live listing URL (https://...)"
          className="flex-1 min-w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
        />
      )}
      <button
        type="button"
        onClick={() => props.onComplete({ taskId: task.id, url: props.urlValue.trim() || undefined })}
        disabled={props.completing}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
      >
        <Check className="w-3.5 h-3.5" /> Complete & Reconcile
      </button>
    </div>
  );
}

function snapshotText(snap: Record<string, unknown>, key: string): string | null {
  const value = snap[key];
  return typeof value === 'string' ? value : null;
}
