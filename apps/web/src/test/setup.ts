import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom has no object URLs; previews only need a stable string.
if (!('createObjectURL' in URL)) {
  Object.assign(URL, {
    createObjectURL: () => `blob:test/${crypto.randomUUID()}`,
    revokeObjectURL: () => undefined,
  });
}

// findBy / waitFor: IndexedDB saves can take over the default 1 s when the whole suite runs in parallel.
configure({ asyncUtilTimeout: 3000 });

afterEach(() => {
  cleanup();
  localStorage.clear();
});
