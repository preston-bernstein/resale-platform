import type { ChannelSummary } from '@/shared/api/apiClient';
import { ChannelCard, ChannelsHeader, CsvExports, SaleEmailForm, useChannelsPage } from '@/features/channels';
import { LoadError } from '@/shared/components/LoadError';
import { Alert } from '@/shared/ui/alert';
import { ChannelControls } from '@/features/connect';
import { AccountPanel, ErrorCatalog } from '@/features/accounts';

export function ChannelsPage() {
  const page = useChannelsPage();
  return (
    <div className="space-y-6">
      <ChannelsHeader
        onToggleEmailIngest={page.saleEmail.toggle}
        onTestPush={() => page.testPush.mutate()}
        pushPending={page.testPush.isPending}
      />
      <CsvExports />
      <ErrorCatalog />
      {page.saleEmail.show && <SaleEmailForm saleEmail={page.saleEmail} />}
      {page.notice && (
        <Alert variant="success">{page.notice}</Alert>
      )}
      <LoadError error={page.loadError} />
      {page.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading marketplace catalog...</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {page.channels.map((ch) => (
            <Marketplace key={ch.id} channel={ch} onNotice={page.setNotice} />
          ))}
        </div>
      )}
    </div>
  );
}

function Marketplace({ channel, onNotice }: { channel: ChannelSummary; onNotice: (msg: string) => void }) {
  return (
    <ChannelCard
      channel={channel}
      controls={
        <>
          <ChannelControls channel={channel} onNotice={onNotice} />
          <AccountPanel channel={channel} />
        </>
      }
    />
  );
}
