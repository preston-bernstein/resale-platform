import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { scrubSecrets } from './scrub.js';

describe('shared/product/scrub', () => {
  it('strips marketplace-specific eBay v^1.1# and Etsy key:secret tokens alongside standard secrets (fast-check)', async () => {
    const tokenArb = fc.stringMatching(/^[A-Za-z0-9._~+-]{12,40}$/);
    const etsyKeyArb = fc.stringMatching(/^[a-z0-9]{20,28}$/);
    const etsySecretArb = fc.stringMatching(/^[a-z0-9]{10,18}$/);

    await fc.assert(
      fc.property(tokenArb, etsyKeyArb, etsySecretArb, (tok, etsyKey, etsySec) => {
        const ebayTok = `v^1.1#${tok.replaceAll('.', 'A')}`;
        const ebayOut = scrubSecrets(`failed with token ${ebayTok}`);
        expect(ebayOut).toContain('[REDACTED_EBAY_TOKEN]');
        expect(ebayOut).not.toContain(ebayTok);

        const etsyPair = `${etsyKey}:${etsySec}`;
        const etsyOut = scrubSecrets(`x-api-key ${etsyPair}`);
        expect(etsyOut).toContain('[REDACTED_API_KEY]');
        expect(etsyOut).not.toContain(etsyPair);
      }),
      { numRuns: 200 },
    );
  });
});
