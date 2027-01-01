import type { ChannelSummary } from '@/shared/api/apiClient';

/** What every Tier-1 control needs: its channel, the chosen environment and where to report outcomes. */
export interface Tier1Context {
  channel: ChannelSummary;
  environment: string;
  onNotice: (message: string) => void;
}
