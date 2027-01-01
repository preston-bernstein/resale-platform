import type { ChannelSummary } from '@/shared/api/apiClient';
import { Tier1ChannelControls } from './Tier1ChannelControls';
import { Tier2ChannelControls } from './Tier2ChannelControls';

/** The connection controls a marketplace tier calls for. */
export function ChannelControls({ channel, onNotice }: { channel: ChannelSummary; onNotice: (msg: string) => void }) {
  return channel.tier === 1 ? (
    <Tier1ChannelControls channel={channel} onNotice={onNotice} />
  ) : (
    <Tier2ChannelControls channel={channel} onNotice={onNotice} />
  );
}
