import { execFileSync } from 'node:child_process';

import { describe, expect, it } from 'vitest';

// WHY: layout-depth-and-folder-size warns at 20 tracked files in one folder.
const WARN_AT = 20;

const crowdedFolders = (root: string): [string, number][] => {
  const tracked = execFileSync('git', ['ls-files', root], { encoding: 'utf8' });
  const counts = new Map<string, number>();
  for (const file of tracked.trim().split('\n')) {
    const folder = file.slice(0, file.lastIndexOf('/'));
    counts.set(folder, (counts.get(folder) ?? 0) + 1);
  }
  return [...counts].filter(([, count]) => count >= WARN_AT);
};

describe('the source folders', () => {
  it.each(['shared/src', 'domains/channels/src'])(
    'under %s hold fewer files than the warning limit',
    (root) => {
      expect(crowdedFolders(root)).toEqual([]);
    },
  );
});
