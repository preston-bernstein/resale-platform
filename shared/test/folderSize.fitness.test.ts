import { execFileSync } from 'node:child_process';

import { describe, expect, it } from 'vitest';

// WHY: layout-depth-and-folder-size warns at 20 tracked files in one folder.
const WARN_AT = 20;

describe('the generic shared folder', () => {
  it('holds fewer files directly than the warning limit, in it and below it', () => {
    const tracked = execFileSync('git', ['ls-files', 'shared/src/generic'], { encoding: 'utf8' });
    const counts = new Map<string, number>();
    for (const file of tracked.trim().split('\n')) {
      const folder = file.slice(0, file.lastIndexOf('/'));
      counts.set(folder, (counts.get(folder) ?? 0) + 1);
    }
    expect([...counts].filter(([, count]) => count >= WARN_AT)).toEqual([]);
  });
});
