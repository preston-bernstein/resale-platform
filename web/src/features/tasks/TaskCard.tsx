import { Check, Copy, ExternalLink } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import type { ManualTask } from '@/shared/api/apiClient';

export interface TaskCardProps {
  task: ManualTask;
  urlValue: string;
  onUrlChange: (value: string) => void;
  onCopy: (label: string, value: string) => void;
  onComplete: (params: { taskId: string; url?: string | undefined }) => void;
  completing: boolean;
}

export function TaskCard(props: TaskCardProps) {
  const { task } = props;
  const kitPrice = snapshotText(task.payload_snapshot, 'askPriceUsd');
  const isPublish = task.task_type === 'publish';
  return (
    <Card asChild tone={task.urgency === 'urgent' ? 'urgent' : 'default'} arrange="stack">
      <article>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-sm">{task.item_title}</div>
          <div className="text-xs text-subtle-foreground">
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
            className="inline-flex items-center gap-1 text-xs font-medium text-success-foreground hover:underline"
          >
            Open Listing <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
      {isPublish && <CopyKitButtons task={task} kitPrice={kitPrice} onCopy={props.onCopy} />}
      <TaskCompletion {...props} isPublish={isPublish} />
    </article>
    </Card>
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
      <CopyButton label="Copy Title" onClick={() => onCopy('title', kitTitle)} />
      {kitDesc && <CopyButton label="Copy Description" onClick={() => onCopy('description', kitDesc)} />}
      {kitPrice && <CopyButton label={`Copy ${kitPrice}`} onClick={() => onCopy('price', kitPrice)} />}
    </div>
  );
}

function CopyButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="secondary" size="xs" onClick={onClick}>
      <Copy className="w-3.5 h-3.5" /> {label}
    </Button>
  );
}

function TaskCompletion(props: TaskCardProps & { isPublish: boolean }) {
  const { task } = props;
  return (
    <div className="flex flex-wrap gap-2">
      {props.isPublish && (
        <Input
          size="sm"
          value={props.urlValue}
          onChange={(e) => props.onUrlChange(e.target.value)}
          placeholder="Paste live listing URL (https://...)"
          className="flex-1 min-w-48"
        />
      )}
      <Button
        variant="success"
        size="sm"
        onClick={() => props.onComplete({ taskId: task.id, url: props.urlValue.trim() || undefined })}
        disabled={props.completing}
      >
        <Check className="w-3.5 h-3.5" /> Complete & Reconcile
      </Button>
    </div>
  );
}

function snapshotText(snap: Record<string, unknown>, key: string): string | null {
  const value = snap[key];
  return typeof value === 'string' ? value : null;
}
