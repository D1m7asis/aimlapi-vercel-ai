import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'edge-runtime',
    include: ['tests/**/*.edge.test.ts', 'tests/**/*.test.ts', 'src/**/*.test.ts'], // ← добавили src
    globals: true,
    mockReset: true,
    restoreMocks: true,
    reporters: 'default',
  },
});
