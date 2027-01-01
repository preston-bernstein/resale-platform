import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

// WHY: GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4. TypeDoc asks for minimatch 10, which is inside both ranges.
const VULNERABLE_FROM = [7, 0, 0];
const FIXED_IN = [11, 0, 8];

interface Lock {
  packages: Record<string, { version?: string }>;
}

const compare = (left: number[], right: number[]): number =>
  left.map((part, index) => part - (right[index] ?? 0)).find((diff) => diff !== 0) ?? 0;

describe('the root lockfile', () => {
  it('holds no minimatch inside the advisory ranges', () => {
    const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as Lock;
    const vulnerable = Object.entries(lock.packages)
      .filter(([path]) => path.endsWith('node_modules/minimatch'))
      .filter(([, entry]) => {
        const version = (entry.version ?? '').split('.').map(Number);
        return compare(version, VULNERABLE_FROM) >= 0 && compare(version, FIXED_IN) < 0;
      })
      .map(([path, entry]) => `${path}@${entry.version}`);
    expect(vulnerable).toEqual([]);
  });
});
