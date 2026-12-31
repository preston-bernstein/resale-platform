import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  classifyRemoteState,
  containsMarker,
  extractListingId,
} from '../../src/core/automationMarkers.js';
import { AUTOMATION_RECIPES } from '../../src/core/automationRecipes.js';

const recipe = AUTOMATION_RECIPES.mercari;

describe('containsMarker', () => {
  it('matches ignoring case and ignores empty marker lists', () => {
    expect(containsMarker('Please Solve The CAPTCHA', ['captcha'])).toBe(true);
    expect(containsMarker('hello', ['captcha'])).toBe(false);
    expect(containsMarker('hello', [])).toBe(false);
  });
});

describe('classifyRemoteState', () => {
  it('treats 404 and 410 as ended', () => {
    for (const status of [404, 410]) {
      expect(classifyRemoteState(recipe, { status, content: '' })).toEqual({
        exists: false,
        status: 'ended',
        priceCents: null,
      });
    }
  });

  it('treats an ended marker as ended even with status 200', () => {
    expect(classifyRemoteState(recipe, { status: 200, content: 'Item not found' }).status).toBe(
      'ended',
    );
  });

  it('reports sold and active', () => {
    expect(classifyRemoteState(recipe, { status: 200, content: 'SOLD' })).toMatchObject({
      exists: true,
      status: 'sold',
    });
    expect(classifyRemoteState(recipe, { status: 200, content: 'buy now' })).toMatchObject({
      exists: true,
      status: 'active',
    });
  });
});

describe('extractListingId', () => {
  it('reads the id and ignores the query string', () => {
    expect(extractListingId(recipe, 'https://www.mercari.com/us/item/m123/?ref=x')).toBe('m123');
  });

  it('returns null when the url is not a listing', () => {
    expect(extractListingId(recipe, 'https://www.mercari.com/sell/')).toBeNull();
  });
});

it('finds a lowercase marker anywhere in a page, whatever the page casing', async () => {
  await fc.assert(
    fc.property(
      fc.string(),
      fc.stringMatching(/^[a-z ]{1,20}$/),
      fc.string(),
      (before, marker, after) => {
        expect(containsMarker(`${before}${marker.toUpperCase()}${after}`, [marker])).toBe(true);
      },
    ),
  );
});
