import { describe, expect, it } from 'vitest';
import { deriveActionTokenSecret, verifyActionToken } from '#generic/actionToken.js';
import {
  buildAppDeepLink,
  buildSignedAction,
  createTenantAlertLinks,
  isActionTokenKind,
} from './actionTokens.js';

const SECRET = deriveActionTokenSecret(Buffer.alloc(32, 0x42));
const TENANT_ID = '00000000-0000-4000-8000-000000000000';
const RESOURCE_ID = '22222222-2222-4222-8222-222222222222';

describe('shared/product/actionTokens', () => {
  it('validates allowed action token kinds', () => {
    expect(isActionTokenKind('reservation.release')).toBe(true);
    expect(isActionTokenKind('manual_task.complete')).toBe(true);
    expect(isActionTokenKind('item.delete')).toBe(false);
  });

  it('builds deep links and signed action payloads cleanly', () => {
    expect(buildAppDeepLink(undefined, '/tasks/1')).toBeUndefined();
    expect(buildAppDeepLink('https://resale.tailnet///', 'tasks/1')).toBe(
      'https://resale.tailnet/tasks/1',
    );
    expect(
      buildSignedAction(
        { appPublicUrl: 'https://resale.tailnet' },
        { tenantId: TENANT_ID, action: 'reservation.release', resourceId: RESOURCE_ID },
      ),
    ).toBeUndefined();

    const signed = buildSignedAction(
      { appPublicUrl: 'https://resale.tailnet/', actionTokenSecret: SECRET },
      { tenantId: TENANT_ID, action: 'manual_task.complete', resourceId: RESOURCE_ID },
    );
    expect(signed?.url).toBe('https://resale.tailnet/api/actions');
    const claims = verifyActionToken(SECRET, signed!.token);
    expect(claims).toMatchObject({
      tid: TENANT_ID,
      act: 'manual_task.complete',
      rid: RESOURCE_ID,
    });
  });

  it('creates tenant alert link builders with and without signing secrets', () => {
    expect(createTenantAlertLinks({}, TENANT_ID)).toEqual({});

    const viewOnly = createTenantAlertLinks({ appPublicUrl: 'https://resale.tailnet' }, TENANT_ID);
    expect(viewOnly.taskUrl?.('t-1')).toBe('https://resale.tailnet/tasks/t-1');
    expect(viewOnly.conflictUrl?.('c-1')).toBe('https://resale.tailnet/conflicts/c-1');
    expect(viewOnly.reservationUrl?.('r-1')).toBe('https://resale.tailnet/reservations/r-1');
    expect(viewOnly.offerUrl?.('o-1')).toBe('https://resale.tailnet/offers/o-1');
    expect(viewOnly.itemOffersUrl?.('i-1')).toBe('https://resale.tailnet/items/i-1?tab=offers');
    expect(viewOnly.channelUrl?.('ebay')).toBe('https://resale.tailnet/channels/ebay');
    expect(viewOnly.completeTaskAction).toBeUndefined();
    expect(viewOnly.releaseReservationAction).toBeUndefined();

    const full = createTenantAlertLinks(
      { appPublicUrl: 'https://resale.tailnet', actionTokenSecret: SECRET },
      TENANT_ID,
    );
    const taskBtn = full.completeTaskAction?.(RESOURCE_ID, 'Mark Done');
    expect(taskBtn).toMatchObject({
      action: 'http',
      label: 'Mark Done',
      url: 'https://resale.tailnet/api/actions',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      clear: true,
    });
    const bodyObj = JSON.parse(taskBtn!.body!) as { token: string };
    expect(verifyActionToken(SECRET, bodyObj.token)).toMatchObject({
      tid: TENANT_ID,
      act: 'manual_task.complete',
      rid: RESOURCE_ID,
    });
    const relBtn = full.releaseReservationAction?.(RESOURCE_ID, 'Release');
    expect(relBtn?.url).toBe('https://resale.tailnet/api/actions');
  });
});
