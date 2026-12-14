import 'fake-indexeddb/auto';
import { afterEach, vi } from 'vitest';

if (typeof URL !== 'undefined') {
  if (typeof URL.createObjectURL !== 'function') {
    URL.createObjectURL = () => 'blob:mock-url';
  }
  if (typeof URL.revokeObjectURL !== 'function') {
    URL.revokeObjectURL = () => {};
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});
