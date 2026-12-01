import type { NtfyAction, NtfyMessage } from '#generic/ntfy.js';
import { type AlertLinkConfig, createTenantAlertLinks } from '#product/actionTokens.js';

export function buildExpiredReservationAlert(
  reservation: { id: string; tenant_id: string; kind: string },
  linkConfig?: AlertLinkConfig,
): NtfyMessage {
  const links = linkConfig ? createTenantAlertLinks(linkConfig, reservation.tenant_id) : {};
  const viewUrl = links.reservationUrl?.(reservation.id);
  const releaseBtn = links.releaseReservationAction?.(reservation.id, 'Release & Resume');
  const actions: NtfyAction[] = [];
  if (releaseBtn) actions.push(releaseBtn);
  if (viewUrl) actions.push({ action: 'view', label: 'Mark Sold / Extend', url: viewUrl });
  return {
    title: 'Local pickup / payment reservation expired',
    body: `Reservation ${reservation.id} (${reservation.kind}) passed its hold window. Confirm sale or release to resume online listings.`,
    priority: 'high',
    tags: ['hourglass'],
    ...(viewUrl ? { clickUrl: viewUrl } : {}),
    ...(actions.length > 0 ? { actions } : {}),
  };
}
