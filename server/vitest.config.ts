import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // setup 在所有测试文件加载前执行，保证 prisma 连的是 test.db 而不是 dev.db
    setupFiles: ['./tests/setup-env.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // 所有测试文件共用同一个 prisma/test.db，每个文件启动时都会先删再拷一份 dev.db。
    // 并行跑多个文件时会互相删库，出现随机 500/「注册失败」和整文件跳过，所以文件之间串行执行。
    fileParallelism: false,
  },
});
