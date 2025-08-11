import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'edge-runtime',
    include: ['tests/**/*.edge.test.ts', 'tests/**/*.test.ts', 'src/**/*.edge.test.ts', 'src/**/*.test.ts'],
    globals: true,
    mockReset: true,
    restoreMocks: true,
    reporters: 'default',
  },
});
