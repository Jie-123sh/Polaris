import 'dotenv/config';

function read(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`缺少环境变量 ${name}，请参考 .env.example 配置`);
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: read('JWT_SECRET', 'dev-only-secret-change-me'),
  ai: {
    baseUrl: process.env.AI_BASE_URL ?? '',
    apiKey: process.env.AI_API_KEY ?? '',
    model: process.env.AI_MODEL ?? 'deepseek-chat',
    // 拍照解题要能读图的模型，和出题用的文本模型分开配
    visionModel: process.env.AI_VISION_MODEL ?? process.env.AI_MODEL ?? 'gpt-4o-mini',
    enabled: Boolean(process.env.AI_API_KEY && process.env.AI_BASE_URL),
  },
};

if (process.env.NODE_ENV !== 'production' && env.jwtSecret === 'dev-only-secret-change-me') {
  console.warn('[env] 正在使用默认 JWT_SECRET，仅限本地开发');
}
if (!env.ai.enabled) {
  console.warn('[env] 未配置 AI_API_KEY，出题将使用降级生成器（规则切句，质量有限）');
}
