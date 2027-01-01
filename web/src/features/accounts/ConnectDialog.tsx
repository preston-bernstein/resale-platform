import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import type { ChannelSummary } from '@/shared/api/apiClient';
import { ConnectForm } from './ConnectForm';
import { FlowProgress } from './FlowProgress';
import { useAccountFlow } from './useAccountFlow';

interface Props {
  channel: ChannelSummary;
  onClose: () => void;
}

/** Mounted only while open, so closing it forgets the typed password. */
export function ConnectDialog({ channel, onClose }: Props) {
  const flow = useAccountFlow(channel.id);
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Connect {channel.displayName}</DialogTitle>
          <DialogDescription>
            {channel.automation?.dryRun
              ? 'Dry run is on: forms are filled, but the last button is not pressed.'
              : 'Your password is stored encrypted and never shown again.'}
          </DialogDescription>
        </DialogHeader>
        {flow.flowId ? (
          <FlowProgress latest={flow.latest} onRetry={() => flow.start.reset()} />
        ) : (
          <ConnectForm pending={flow.start.isPending} error={flow.start.error} onSubmit={flow.start.mutate} />
        )}
      </DialogContent>
    </Dialog>
  );
}
