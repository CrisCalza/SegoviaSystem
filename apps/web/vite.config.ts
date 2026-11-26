/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: fileURLToPath(new URL('.', import.meta.url)),
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 5173 },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/,
            },
            // Loaded only with VITE_AUTH_MODE=supabase (dynamic import in data/supabase/client.ts).
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            { name: 'vendor', test: /node_modules[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    // Playwright specs in e2e/ run with `pnpm e2e`, not with Vitest.
    include: ['src/**/*.test.{ts,tsx}', 'tests/node/**/*.test.ts'],
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Integration tests (forms, uploads in IndexedDB) take a few seconds under parallel load.
    testTimeout: 15_000,
  },
});
