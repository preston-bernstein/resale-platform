import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { LoadError } from '@/shared/components/LoadError';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { accountErrorsQuery } from './api';

export function ErrorCatalog() {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-2">
      <Button variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        All possible errors
      </Button>
      {open && <ErrorList />}
    </div>
  );
}

function ErrorList() {
  const { data, error } = useQuery(accountErrorsQuery());
  return (
    <Card arrange="stack-sm">
      <LoadError error={error} />
      <dl className="space-y-2 text-xs motion-safe:animate-enter">
        {data?.errors.map((item) => (
          <div key={item.code}>
            <dt className="font-medium">{item.title}</dt>
            <dd className="text-muted-foreground">{item.fix}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
