import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom has no object URLs; previews only need a stable string.
if (!('createObjectURL' in URL)) {
  Object.assign(URL, {
    createObjectURL: () => `blob:test/${crypto.randomUUID()}`,
    revokeObjectURL: () => undefined,
  });
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});
