import type { useChannelsPage } from './useChannelsPage';

type SaleEmail = ReturnType<typeof useChannelsPage>['saleEmail'];

export function SaleEmailForm({ saleEmail }: { saleEmail: SaleEmail }) {
  const { email, setEmailField, ingest } = saleEmail;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
      <div className="text-sm font-semibold">Email-to-Event Sale Sync</div>
      <p className="text-xs text-slate-600">
        Paste a sale confirmation email to match an active listing and trigger delist fan-out, or forward emails from n8n/IMAP to{' '}
        <code className="px-1 py-0.5 rounded bg-slate-100">POST /api/listings/email-sale-ingest</code>.
      </p>
      <EmailFields email={email} setEmailField={setEmailField} />
      <button
        type="button"
        onClick={() => ingest.mutate()}
        disabled={!email.from.trim() || !email.subject.trim() || ingest.isPending}
        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
      >
        {ingest.isPending ? 'Processing...' : 'Process Sale Email'}
      </button>
    </div>
  );
}

function EmailFields({ email, setEmailField }: Pick<SaleEmail, 'email' | 'setEmailField'>) {
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <input
          type="text"
          value={email.from}
          onChange={(e) => setEmailField('from', e.target.value)}
          placeholder="From (e.g. orders@poshmark.com)"
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
        />
        <input
          type="text"
          value={email.subject}
          onChange={(e) => setEmailField('subject', e.target.value)}
          placeholder="Subject (e.g. Congrats! Your item sold)"
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
        />
      </div>
      <textarea
        rows={3}
        value={email.text}
        onChange={(e) => setEmailField('text', e.target.value)}
        placeholder="Paste sale email body (order #, title, sale price)..."
        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
      />
    </>
  );
}
