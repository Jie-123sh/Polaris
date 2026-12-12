import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // setup 在所有测试文件加载前执行，保证 prisma 连的是 test.db 而不是 dev.db
    setupFiles: ['./tests/setup-env.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
