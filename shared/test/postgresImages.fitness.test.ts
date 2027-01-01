import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

// WHY: production runs PostgreSQL 17 (pg-version-pinned), and every image names a full release
// (docker-pin-digest). A major-only tag does not say which release runs.
const POSTGRES_IMAGE = /postgres:17\.\d+-alpine[\d.]*@sha256:[0-9a-f]{64}/;

const read = (file: string): string => readFileSync(file, 'utf8');

const imageRefs = (text: string): string[] =>
  [...text.matchAll(/^\s*(?:image:|FROM)\s+(\S+)/gm)].map((match) => match[1] ?? '');

const IMAGE_FILES = [
  'docker-compose.yml',
  'docker/Dockerfile.backup',
  'docker/Dockerfile.web',
  'docker/Dockerfile.webhook-ingress',
  'docker/Dockerfile.worker',
];

describe('the container images', () => {
  it.each(IMAGE_FILES)('%s tags every image with at least major and minor', (file) => {
    const refs = imageRefs(read(file));
    expect(refs.length).toBeGreaterThan(0);
    expect(refs.filter((ref) => !/:v?\d+\.\d+[\w.-]*@sha256:/.test(ref))).toEqual([]);
  });

  it.each(['docker-compose.yml', 'docker/Dockerfile.backup', 'scripts/restoreSmoke.sh'])(
    '%s runs PostgreSQL 17',
    (file) => {
      expect(read(file)).toMatch(POSTGRES_IMAGE);
      expect(read(file)).not.toMatch(/postgres:18/);
    },
  );

  // WHY: the 17 image keeps its data in data/. A mount one level up would leave the data in an
  // anonymous volume that the next upgrade drops.
  it('mounts the data volume where PostgreSQL 17 writes', () => {
    expect(read('docker-compose.yml')).toContain('pg_data:/var/lib/postgresql/data\n');
  });
});
