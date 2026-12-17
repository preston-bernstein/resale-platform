import { BellRing, Camera } from 'lucide-react';
import { Link } from 'react-router-dom';

export function QueueHeader(props: { onTestPush: () => void; pushPending: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Action Queue</h1>
        <p className="text-sm text-slate-600">
          Urgent delists, buyer offers, local holds, and channel alerts in one place.
        </p>
      </div>
      <div className="flex gap-2">
        <Link
          to="/intake"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
        >
          <Camera className="w-4 h-4" /> Quick Intake
        </Link>
        <button
          type="button"
          onClick={props.onTestPush}
          disabled={props.pushPending}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
        >
          <BellRing className="w-4 h-4 text-emerald-600" />
          {props.pushPending ? 'Sending...' : 'Test ntfy'}
        </button>
      </div>
    </div>
  );
}
