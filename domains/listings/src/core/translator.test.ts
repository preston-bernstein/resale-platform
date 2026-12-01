import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { CanonicalItem, ItemPhoto, SatelliteDetails } from '#inventory';
import {
  computeChannelAskPriceCents,
  DEFAULT_FEE_PROFILES,
  mapConditionForChannel,
  translateForChannel,
  truncateOnWordBoundary,
} from './translator.js';

const graphemeSegmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });

function graphemeCount(s: string): number {
  return Array.from(graphemeSegmenter.segment(s)).length;
}

function makeItem(overrides: Partial<CanonicalItem> = {}): CanonicalItem {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    tenant_id: '22222222-2222-4222-8222-222222222222',
    internal_sku: 'SKU-1',
    category: 'book',
    title: 'Dune First Edition',
    description: 'Clean copy.',
    status: 'Listed',
    location_id: null,
    weight_oz: 12,
    length_in: null,
    width_in: null,
    height_in: null,
    acquisition_cost_cents: 1000,
    acquisition_date: '2026-01-01',
    listing_price_cents: 5000,
    floor_price_cents: 3500,
    auto_accept_price_cents: 4500,
    target_net_floor_cents: null,
    sale_price_cents: null,
    sale_platform: null,
    sale_date: null,
    notes: 'SECRET_PRIVATE_NOTE',
    ...overrides,
  };
}

describe('listings translator property-based invariants (fast-check)', () => {
  it('truncateOnWordBoundary NEVER exceeds maxLen graphemes and NEVER emits lone UTF-16 surrogates', () => {
    fc.assert(
      fc.property(
        fc.string({ unit: 'grapheme', minLength: 0, maxLength: 260 }),
        fc.integer({ min: 1, max: 140 }),
        (rawTitle, maxLen) => {
          const out = truncateOnWordBoundary(rawTitle, maxLen);
          expect(graphemeCount(out)).toBeLessThanOrEqual(maxLen);
          expect(/\p{Surrogate}/u.test(out)).toBe(false);
          expect(out).toBe(out.trim());
        },
      ),
      { numRuns: 500 },
    );
  });

  it('truncateOnWordBoundary is idempotent for any valid title and limit', () => {
    fc.assert(
      fc.property(
        fc.string({ unit: 'grapheme', minLength: 0, maxLength: 260 }),
        fc.integer({ min: 1, max: 140 }),
        (rawTitle, maxLen) => {
          const once = truncateOnWordBoundary(rawTitle, maxLen);
          expect(truncateOnWordBoundary(once, maxLen)).toBe(once);
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe('listings translator deterministic unit coverage', () => {
  it('handles exact word boundaries and mid-word fallback in truncateOnWordBoundary', () => {
    expect(truncateOnWordBoundary('exact len', 9)).toBe('exact len');
    expect(truncateOnWordBoundary('  hello   world   foo ', 11)).toBe('hello world');
    expect(truncateOnWordBoundary('alpha beta gamma', 12)).toBe('alpha beta');
    expect(truncateOnWordBoundary('abcde fghij', 10)).toBe('abcde fghi');
    expect(truncateOnWordBoundary('abcdef ghij', 10)).toBe('abcdef');
    expect(truncateOnWordBoundary('ab supercalifragilistic', 10)).toBe('ab superca');
    expect(truncateOnWordBoundary('ab        cd', 3)).toBe('ab');
  });

  it('maps conditions across Discogs, Reverb, eBay (including unmapped fallback), and passthrough channels', () => {
    expect(mapConditionForChannel('music_media', 'VG+', 'discogs')).toBe('VG+');
    expect(mapConditionForChannel('music_gear', 'Mint', 'reverb')).toBe('Mint');
    expect(mapConditionForChannel('clothing', 'NWT', 'ebay')).toBe('NEW_WITH_TAGS');
    expect(mapConditionForChannel('clothing', 'NWOT', 'ebay')).toBe('NEW_WITHOUT_TAGS');
    expect(mapConditionForChannel('book', 'New', 'ebay')).toBe('NEW');
    expect(mapConditionForChannel('music_gear', 'Brand New', 'ebay')).toBe('NEW');
    expect(mapConditionForChannel('book', 'Like New', 'ebay')).toBe('LIKE_NEW');
    expect(mapConditionForChannel('music_gear', 'Mint', 'ebay')).toBe('USED_EXCELLENT');
    expect(mapConditionForChannel('clothing', 'EUC', 'ebay')).toBe('USED_EXCELLENT');
    expect(mapConditionForChannel('electronics', 'Excellent', 'ebay')).toBe('USED_EXCELLENT');
    expect(mapConditionForChannel('book', 'Very Good', 'ebay')).toBe('USED_VERY_GOOD');
    expect(mapConditionForChannel('clothing', 'GUC', 'ebay')).toBe('USED_GOOD');
    expect(mapConditionForChannel('book', 'Good', 'ebay')).toBe('USED_GOOD');
    expect(mapConditionForChannel('book', 'Acceptable', 'ebay')).toBe('USED_ACCEPTABLE');
    expect(mapConditionForChannel('music_gear', 'Fair', 'ebay')).toBe('USED_ACCEPTABLE');
    expect(mapConditionForChannel('music_gear', 'Poor', 'ebay')).toBe('USED_ACCEPTABLE');
    expect(mapConditionForChannel('electronics', 'For Parts', 'ebay')).toBe(
      'FOR_PARTS_OR_NOT_WORKING',
    );
    expect(mapConditionForChannel('music_gear', 'Non Functioning', 'ebay')).toBe(
      'FOR_PARTS_OR_NOT_WORKING',
    );
    expect(mapConditionForChannel('book', 'CustomGrade', 'ebay')).toBe('USED_GOOD');
    expect(mapConditionForChannel('clothing', 'EUC', 'poshmark')).toBe('EUC');
  });

  it('computes canonical_gross and net_parity ask prices and rejects null listing_price_cents', () => {
    expect(() =>
      computeChannelAskPriceCents(
        { listing_price_cents: null, target_net_floor_cents: null },
        DEFAULT_FEE_PROFILES.ebay,
      ),
    ).toThrow(/listing_price_cents is null/);

    expect(
      computeChannelAskPriceCents(
        { listing_price_cents: 5000, target_net_floor_cents: null },
        DEFAULT_FEE_PROFILES.ebay,
      ),
    ).toBe(5000);

    expect(
      computeChannelAskPriceCents(
        { listing_price_cents: 5000, target_net_floor_cents: null },
        { ...DEFAULT_FEE_PROFILES.poshmark, pricingStrategy: 'net_parity' },
      ),
    ).toBe(6300);
  });

  it('renders all 6 category satellites, enforces eligibility, sorts/caps photos, and strips private notes', () => {
    const cases: Array<{
      category: CanonicalItem['category'];
      channel: 'ebay' | 'discogs' | 'reverb';
      details: SatelliteDetails;
      expectedLines: string[];
      absentSubstrings?: string[];
    }> = [
      {
        category: 'book',
        channel: 'ebay',
        details: {
          author: 'Frank Herbert',
          publisher: 'Chilton',
          isbn: '9780441172719',
          edition_notes: '   ',
          condition: 'Very Good',
        },
        expectedLines: [
          'Author: Frank Herbert',
          'Publisher: Chilton',
          'ISBN: 9780441172719',
          'Condition: Very Good',
        ],
        absentSubstrings: ['Edition:'],
      },
      {
        category: 'clothing',
        channel: 'ebay',
        details: {
          brand: 'Patagonia',
          size_label: 'M',
          color_name: 'Navy',
          material_name: 'Fleece',
          department_name: 'Mens',
          pit_to_pit_in: 22,
          length_in: 27,
          sleeve_length_in: 25,
          waist_in: 32,
          rise_in: 11,
          inseam_in: 30,
          leg_opening_in: 8,
          hip_in: 38,
          condition: 'EUC',
        },
        expectedLines: [
          'Brand: Patagonia',
          'Size: M',
          'Color: Navy',
          'Material: Fleece',
          'Department: Mens',
          'Pit to Pit: 22"',
          'Length: 27"',
          'Sleeve: 25"',
          'Waist: 32"',
          'Rise: 11"',
          'Inseam: 30"',
          'Leg Opening: 8"',
          'Hip: 38"',
          'Condition: EUC',
        ],
      },
      {
        category: 'electronics',
        channel: 'ebay',
        details: {
          device_type: 'laptop',
          brand: 'Apple',
          model: 'MacBook Air',
          processor: 'M2',
          ram_gb: 16,
          storage_gb: 512,
          screen_size_in: 13.6,
          battery_health_pct: 95,
          battery_cycle_count: 0,
          accessories_included: 'MagSafe charger',
          condition: 'Excellent',
        },
        expectedLines: [
          'Brand: Apple',
          'Model: MacBook Air',
          'Processor: M2',
          'RAM: 16GB',
          'Storage: 512GB',
          'Screen: 13.6"',
          'Battery Health: 95%',
          'Battery Cycles: 0',
          'Includes: MagSafe charger',
          'Condition: Excellent',
        ],
      },
      {
        category: 'music_media',
        channel: 'discogs',
        details: {
          artist: 'Miles Davis',
          release_title: 'Kind of Blue',
          format: 'LP',
          label: 'Columbia',
          catalog_number: 'CL 1355',
          release_year: 1959,
          discogs_release_id: 12345,
          condition: 'VG+',
          sleeve_condition: 'VG',
        },
        expectedLines: [
          'Artist: Miles Davis',
          'Release: Kind of Blue',
          'Format: LP',
          'Label: Columbia',
          'Catalog #: CL 1355',
          'Year: 1959',
          'Media Condition: VG+',
          'Sleeve Condition: VG',
        ],
      },
      {
        category: 'music_gear',
        channel: 'reverb',
        details: {
          make: 'Fender',
          model: 'Telecaster',
          year_or_era: '1998',
          finish: 'Sunburst',
          functional_notes: 'Fresh setup',
          includes_case: true,
          condition: 'Excellent',
        },
        expectedLines: [
          'Make: Fender',
          'Model: Telecaster',
          'Year/Era: 1998',
          'Finish: Sunburst',
          'Functional Notes: Fresh setup',
          'Includes Case: Yes',
          'Condition: Excellent',
        ],
      },
      {
        category: 'general',
        channel: 'ebay',
        details: {
          brand: 'Pyrex',
          model_or_maker: 'Corning',
          era_or_year: '1960s',
          material: 'Glass',
          condition: 'Good',
          attributes_json: { Pattern: 'Butterprint', Pieces: 3 },
        },
        expectedLines: [
          'Brand: Pyrex',
          'Maker: Corning',
          'Era/Year: 1960s',
          'Material: Glass',
          'Condition: Good',
          'Pattern: Butterprint',
          'Pieces: 3',
        ],
      },
    ];

    const photos: ItemPhoto[] = [
      {
        id: 'p2',
        item_id: 'i1',
        storage_key: 'k/2.jpg',
        mime_type: 'image/jpeg',
        sort_order: 2,
        alt_tag: null,
      },
      {
        id: 'p1',
        item_id: 'i1',
        storage_key: 'k/1.jpg',
        mime_type: 'image/jpeg',
        sort_order: 1,
        alt_tag: null,
      },
    ];

    for (const c of cases) {
      const draft = translateForChannel({
        item: makeItem({ category: c.category }),
        details: c.details,
        photos,
        channel: c.channel,
      });
      expect(draft.description).toBe(`Clean copy.\n\n${c.expectedLines.join('\n')}`);
      expect(draft.description).not.toContain('SECRET_PRIVATE_NOTE');
      for (const bad of c.absentSubstrings ?? []) {
        expect(draft.description).not.toContain(bad);
      }
      expect(draft.photoKeys).toEqual(['k/1.jpg', 'k/2.jpg']);
      expect(draft.inventoryHash).toMatch(/^[0-9a-f]{64}$/);
    }

    // Ineligible channel throws
    expect(() =>
      translateForChannel({
        item: makeItem({ category: 'clothing' }),
        details: cases[1]!.details,
        photos: [],
        channel: 'discogs',
      }),
    ).toThrow(/does not support category/);

    // `includes_case: false`, `titleOverride`, null description, and photoLimit cap (Depop = 8)
    const manyPhotos: ItemPhoto[] = Array.from({ length: 10 }, (_, idx) => ({
      id: `p${idx}`,
      item_id: 'i1',
      storage_key: `k/${idx}.jpg`,
      mime_type: 'image/jpeg',
      sort_order: 10 - idx,
      alt_tag: null,
    }));
    const depopDraft = translateForChannel({
      item: makeItem({ category: 'clothing', description: null }),
      details: cases[1]!.details,
      photos: manyPhotos,
      channel: 'depop',
      titleOverride: 'Custom Override Title',
    });
    expect(depopDraft.title).toBe('Custom Override Title');
    expect(depopDraft.photoKeys).toEqual([
      'k/9.jpg',
      'k/8.jpg',
      'k/7.jpg',
      'k/6.jpg',
      'k/5.jpg',
      'k/4.jpg',
      'k/3.jpg',
      'k/2.jpg',
    ]);
    expect(depopDraft.description.startsWith('Brand: Patagonia')).toBe(true);

    const noCaseGear = translateForChannel({
      item: makeItem({ category: 'music_gear' }),
      details: { ...cases[4]!.details, includes_case: false } as SatelliteDetails,
      photos: [],
      channel: 'reverb',
    });
    expect(noCaseGear.description).not.toContain('Includes Case');

    // Edge cases: invalid maxLen, negative listing price, blank titleOverride, and deterministic attributes_json
    expect(() => truncateOnWordBoundary('Valid Title', 0)).toThrow(/positive integer/);
    expect(() => truncateOnWordBoundary('Valid Title', -5)).toThrow(/positive integer/);
    expect(() =>
      computeChannelAskPriceCents(
        { listing_price_cents: -100, target_net_floor_cents: null },
        DEFAULT_FEE_PROFILES.ebay,
      ),
    ).toThrow(/non-negative integer/);

    const blankOverrideDraft = translateForChannel({
      item: makeItem({ category: 'book', title: 'Fallback Title' }),
      details: cases[0]!.details,
      photos: [],
      channel: 'ebay',
      titleOverride: '   ',
    });
    expect(blankOverrideDraft.title).toBe('Fallback Title');

    const genA = translateForChannel({
      item: makeItem({ category: 'general' }),
      details: {
        condition: 'Good',
        attributes_json: {
          Zebra: 'Last',
          Alpha: 'First',
          Ignored: null,
          Empty: '  ',
          Nested: { a: 1 },
        },
      } as unknown as SatelliteDetails,
      photos: [],
      channel: 'ebay',
    });
    const genB = translateForChannel({
      item: makeItem({ category: 'general' }),
      details: {
        condition: 'Good',
        attributes_json: { Alpha: 'First', Nested: { a: 1 }, Zebra: 'Last' },
      } as unknown as SatelliteDetails,
      photos: [],
      channel: 'ebay',
    });
    expect(genA.inventoryHash).toBe(genB.inventoryHash);
    expect(genA.description).toContain('Nested: {"a":1}');
    expect(genA.description).not.toContain('Ignored:');
    expect(genA.description).not.toContain('Empty:');
  });
});
