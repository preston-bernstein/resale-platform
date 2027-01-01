import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';
import type { useChannelsPage } from './useChannelsPage';

type SaleEmail = ReturnType<typeof useChannelsPage>['saleEmail'];

export function SaleEmailForm({ saleEmail }: { saleEmail: SaleEmail }) {
  const { email, setEmailField, ingest } = saleEmail;
  return (
    <Card arrange="stack-sm">
      <div className="text-sm font-semibold">Email-to-Event Sale Sync</div>
      <p className="text-xs text-subtle-foreground">
        Paste a sale confirmation email to match an active listing and trigger delist fan-out, or forward emails from n8n/IMAP to{' '}
        <code className="px-1 py-0.5 rounded bg-muted">POST /api/listings/email-sale-ingest</code>.
      </p>
      <EmailFields email={email} setEmailField={setEmailField} />
      <Button
        size="sm"
        onClick={() => ingest.mutate()}
        disabled={!email.from.trim() || !email.subject.trim() || ingest.isPending}
      >
        {ingest.isPending ? 'Processing...' : 'Process Sale Email'}
      </Button>
    </Card>
  );
}

function EmailFields({ email, setEmailField }: Pick<SaleEmail, 'email' | 'setEmailField'>) {
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <Input
          size="sm"
          value={email.from}
          onChange={(e) => setEmailField('from', e.target.value)}
          placeholder="From (e.g. orders@poshmark.com)"
        />
        <Input
          size="sm"
          value={email.subject}
          onChange={(e) => setEmailField('subject', e.target.value)}
          placeholder="Subject (e.g. Congrats! Your item sold)"
        />
      </div>
      <Textarea
        size="sm"
        rows={3}
        value={email.text}
        onChange={(e) => setEmailField('text', e.target.value)}
        placeholder="Paste sale email body (order #, title, sale price)..."
      />
    </>
  );
}
