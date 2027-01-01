import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// WHY: jsdom has no ResizeObserver, and the Radix slider and checkbox ask for one.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  },
);
