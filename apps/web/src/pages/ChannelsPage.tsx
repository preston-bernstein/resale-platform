import { ChannelCard } from '../channels/ChannelCard';
import { ChannelsHeader } from '../channels/ChannelsHeader';
import { CsvExports } from '../channels/CsvExports';
import { SaleEmailForm } from '../channels/SaleEmailForm';
import { useChannelsPage } from '../channels/useChannelsPage';
import { LoadError } from '../ui/LoadError';
import { Alert } from '@/ui/alert';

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
            <ChannelCard key={ch.id} channel={ch} onNotice={page.setNotice} />
          ))}
        </div>
      )}
    </div>
  );
}
