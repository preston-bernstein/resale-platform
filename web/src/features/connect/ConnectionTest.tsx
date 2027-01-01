import { CheckCircle2, PlugZap, XCircle } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import type { ChannelTestResult } from '@/shared/api/apiClient';
import type { Tier1Context } from './tier1Context';
import { useConnectionTest } from './useConnectionTest';

export function ConnectionTest(ctx: Tier1Context) {
  const test = useConnectionTest(ctx);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="xs" onClick={() => test.run.mutate()} disabled={test.run.isPending}>
        <PlugZap className="w-3.5 h-3.5" />
        {test.run.isPending ? 'Testing...' : 'Test Connection'}
      </Button>
      {test.result && <TestOutcome result={test.result} />}
    </div>
  );
}

function TestOutcome({ result }: { result: ChannelTestResult }) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs ${
        result.ok ? 'text-success-foreground' : 'text-destructive'
      }`}
    >
      {result.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
      {result.ok
        ? `${result.accountLabel ?? 'Connected'} (${result.latencyMs}ms)`
        : (result.error ?? 'Failed')}
    </span>
  );
}
