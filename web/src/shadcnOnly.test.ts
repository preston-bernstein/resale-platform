/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

const RAW_CONTROL = /<(button|input|select|textarea|label|option|optgroup|dialog|progress|table)\b/g;

const sources = import.meta.glob<string>(['./**/*.tsx', '!./shared/ui/**', '!./**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('screens are built from the shadcn components', () => {
  it('reads the screen files', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20);
  });

  it('writes no plain HTML control outside src/shared/ui', () => {
    const found = Object.entries(sources).flatMap(([file, text]) =>
      [...text.matchAll(RAW_CONTROL)].map((match) => `${file} <${match[1] ?? ''}>`),
    );
    expect(found).toEqual([]);
  });
});
