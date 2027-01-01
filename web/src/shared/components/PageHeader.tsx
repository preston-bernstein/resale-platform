import type { ReactNode } from 'react';

export function PageHeader(props: { title: string; description: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{props.title}</h1>
        <p className="text-sm text-subtle-foreground">{props.description}</p>
      </div>
      {props.actions && <div className="flex flex-wrap gap-2">{props.actions}</div>}
    </div>
  );
}
