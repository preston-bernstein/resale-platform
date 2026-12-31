import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { neutralizeCsvCell } from './csvExport.js';

it('neutralizes every formula prefix and keeps the original text', async () => {
  await fc.assert(
    fc.property(fc.string(), (text) => {
      const cell = neutralizeCsvCell(text);
      expect(cell).not.toMatch(/^[=+\-@\t\r]/);
      expect(cell.endsWith(text)).toBe(true);
    }),
  );
});
