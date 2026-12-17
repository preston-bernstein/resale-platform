import { CheckCircle2, PlugZap, XCircle } from 'lucide-react';
import type { ChannelTestResult } from '../../api/apiClient';
import { useConnectionTest } from './useConnectionTest';
import type { Tier1Context } from './tier1Context';

export function ConnectionTest(ctx: Tier1Context) {
  const test = useConnectionTest(ctx);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => test.run.mutate()}
        disabled={test.run.isPending}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
      >
        <PlugZap className="w-3.5 h-3.5" />
        {test.run.isPending ? 'Testing...' : 'Test Connection'}
      </button>
      {test.result && <TestOutcome result={test.result} />}
    </div>
  );
}

function TestOutcome({ result }: { result: ChannelTestResult }) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs ${
        result.ok ? 'text-emerald-700' : 'text-rose-700'
      }`}
    >
      {result.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
      {result.ok
        ? `${result.accountLabel ?? 'Connected'} (${result.latencyMs}ms)`
        : (result.error ?? 'Failed')}
    </span>
  );
}
