import type { ChannelSummary } from '@/shared/api/apiClient';

type Connection = ChannelSummary['connection'];

export function isDegraded(conn: Connection): boolean {
  return conn?.status === 'action_required' || conn?.circuit_state === 'open';
}

export function statusTone(degraded: boolean, conn: Connection) {
  if (degraded) return 'danger';
  return conn ? 'success' : 'neutral';
}

export function statusLabel(degraded: boolean, conn: Connection): string {
  if (degraded) return 'Action Required';
  return conn ? conn.status : 'Not Connected';
}
